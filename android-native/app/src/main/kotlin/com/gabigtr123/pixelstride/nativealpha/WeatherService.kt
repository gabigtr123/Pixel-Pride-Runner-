package com.gabigtr123.pixelstride.nativealpha

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.CancellationSignal
import android.os.SystemClock
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URI
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.roundToInt

data class PresetCity(
    val name: String,
    val label: String,
    val lat: Double,
    val lon: Double,
)

data class LiveWeatherResult(
    val condition: WeatherCondition,
    val temperatureC: Int,
    val isDay: Boolean,
    val locationLabel: String,
    val windSpeedKmh: Float? = null,
    val precipitationMm: Float? = null,
)

object WeatherService {
    private const val MAX_RESPONSE_BYTES = 64 * 1024
    private const val FAST_CACHE_MAX_AGE_NS = 10L * 60L * 1_000_000_000L // 10 minutes
    private const val FALLBACK_CACHE_MAX_AGE_NS = 2L * 60L * 60L * 1_000_000_000L // 2 hours
    private const val USER_AGENT = "PixelStride-Android/8.6.1 (+https://github.com/gabigtr123/Pixel-Pride-Runner-)"

    private val ioExecutor = Executors.newFixedThreadPool(2) { r ->
        Thread(r, "PixelStride-WeatherIO").apply { isDaemon = true }
    }
    private val timeoutScheduler = Executors.newSingleThreadScheduledExecutor { r ->
        Thread(r, "PixelStride-WeatherTimeout").apply { isDaemon = true }
    }
    private val requestSeq = AtomicInteger(0)
    private val stateLock = Any()

    private var activeGpsCancel: CancellationSignal? = null
    private var activeGpsTimeout: ScheduledFuture<*>? = null
    private var activeHttpConnection: HttpURLConnection? = null

    val PRESET_CITIES = listOf(
        PresetCity("Bucharest", "BUCHAREST", 44.4268, 26.1025),
        PresetCity("London", "LONDON", 51.5074, -0.1278),
        PresetCity("New York", "NEW YORK", 40.7128, -74.0060),
        PresetCity("Tokyo", "TOKYO", 35.6762, 139.6503),
        PresetCity("Oslo", "OSLO", 59.9139, 10.7522),
        PresetCity("Paris", "PARIS", 48.8566, 2.3522),
    )

    fun mapWmoCode(code: Int, temperatureC: Int? = null): WeatherCondition = when {
        code == 45 || code == 48 -> WeatherCondition.FOG
        code in 95..99 -> WeatherCondition.STORM
        code in 71..77 || code in 85..86 -> WeatherCondition.SNOW
        code in 51..67 || code in 80..82 -> WeatherCondition.RAIN
        temperatureC != null && temperatureC >= 33 && code <= 2 -> WeatherCondition.HEAT
        else -> WeatherCondition.CLEAR
    }

    /**
     * Cancels all pending location fixes, timeout timers, and in-flight weather HTTP requests.
     */
    fun cancelAll() {
        requestSeq.incrementAndGet()
        val gpsCancel: CancellationSignal?
        val gpsTimeout: ScheduledFuture<*>?
        val httpConn: HttpURLConnection?
        synchronized(stateLock) {
            gpsCancel = activeGpsCancel
            activeGpsCancel = null
            gpsTimeout = activeGpsTimeout
            activeGpsTimeout = null
            httpConn = activeHttpConnection
            activeHttpConnection = null
        }
        gpsTimeout?.cancel(false)
        gpsCancel?.let { runCatching { it.cancel() } }
        httpConn?.let { conn ->
            ioExecutor.execute { runCatching { conn.disconnect() } }
        }
    }

    private fun cancelActiveGps() {
        val gpsCancel: CancellationSignal?
        val gpsTimeout: ScheduledFuture<*>?
        synchronized(stateLock) {
            gpsCancel = activeGpsCancel
            activeGpsCancel = null
            gpsTimeout = activeGpsTimeout
            activeGpsTimeout = null
        }
        gpsTimeout?.cancel(false)
        gpsCancel?.let { runCatching { it.cancel() } }
    }

    fun fetchAsync(
        lat: Double,
        lon: Double,
        label: String,
        onSuccess: (LiveWeatherResult) -> Unit,
        onError: (String) -> Unit,
    ) {
        if (!lat.isFinite() || !lon.isFinite() || lat !in -90.0..90.0 || lon !in -180.0..180.0) {
            onError("Invalid location coordinates.")
            return
        }
        cancelActiveGps()
        val prevConn = synchronized(stateLock) {
            activeHttpConnection.also { activeHttpConnection = null }
        }
        if (prevConn != null) {
            ioExecutor.execute { runCatching { prevConn.disconnect() } }
        }
        val mySeq = requestSeq.incrementAndGet()
        ioExecutor.execute {
            if (requestSeq.get() != mySeq) return@execute
            var conn: HttpURLConnection? = null
            try {
                val urlStr = String.format(
                    Locale.US,
                    "https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f&current=weather_code,temperature_2m,is_day,wind_speed_10m,precipitation",
                    lat,
                    lon,
                )
                conn = (URI.create(urlStr).toURL().openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 8000
                    readTimeout = 8000
                    setRequestProperty("User-Agent", USER_AGENT)
                    setRequestProperty("Accept", "application/json")
                }
                val replacedConn = synchronized(stateLock) {
                    if (requestSeq.get() != mySeq) {
                        runCatching { conn.disconnect() }
                        return@execute
                    }
                    activeHttpConnection.also { activeHttpConnection = conn }
                }
                replacedConn?.let { runCatching { it.disconnect() } }
                val code = conn.responseCode
                if (code !in 200..299) {
                    if (requestSeq.get() == mySeq) onError("Weather API error ($code)")
                    return@execute
                }
                val body = readBoundedUtf8(conn)
                if (body == null) {
                    if (requestSeq.get() == mySeq) onError("Weather response too large.")
                    return@execute
                }
                if (requestSeq.get() != mySeq) return@execute

                val parsed = parseWeatherJson(body, label)
                if (parsed == null) {
                    if (requestSeq.get() == mySeq) onError("Invalid weather data received.")
                    return@execute
                }
                if (requestSeq.get() == mySeq) {
                    onSuccess(parsed)
                }
            } catch (_: Throwable) {
                if (requestSeq.get() == mySeq) {
                    onError("Could not reach Open-Meteo. Check internet!")
                }
            } finally {
                synchronized(stateLock) {
                    if (activeHttpConnection === conn) activeHttpConnection = null
                }
                runCatching { conn?.disconnect() }
            }
        }
    }

    internal fun parseWeatherJson(body: String, label: String): LiveWeatherResult? {
        val json = runCatching { JSONObject(body) }.getOrNull() ?: return null
        val current = json.optJSONObject("current") ?: return null
        if (!current.has("weather_code") || current.isNull("weather_code")) return null
        if (!current.has("temperature_2m") || current.isNull("temperature_2m")) return null

        val wmoDouble = current.optDouble("weather_code", Double.NaN)
        val tempDouble = current.optDouble("temperature_2m", Double.NaN)
        if (!wmoDouble.isFinite() || !tempDouble.isFinite()) return null

        val wmo = wmoDouble.roundToInt()
        val temp = tempDouble.roundToInt()
        val isDay = if (current.has("is_day") && !current.isNull("is_day")) {
            current.optInt("is_day", 1) != 0
        } else {
            true
        }
        val windRaw = current.optDouble("wind_speed_10m", Double.NaN)
        val precipRaw = current.optDouble("precipitation", Double.NaN)
        return LiveWeatherResult(
            condition = mapWmoCode(wmo, temp),
            temperatureC = temp,
            isDay = isDay,
            locationLabel = label.uppercase(Locale.US),
            windSpeedKmh = if (windRaw.isFinite()) windRaw.toFloat() else null,
            precipitationMm = if (precipRaw.isFinite()) precipRaw.toFloat() else null,
        )
    }

    private fun readBoundedUtf8(conn: HttpURLConnection): String? {
        conn.inputStream.use { input ->
            val out = ByteArrayOutputStream(2048)
            val buffer = ByteArray(4096)
            var total = 0
            while (true) {
                val read = input.read(buffer)
                if (read <= 0) break
                total += read
                if (total > MAX_RESPONSE_BYTES) return null
                out.write(buffer, 0, read)
            }
            return out.toString(Charsets.UTF_8.name())
        }
    }

    /**
     * Requests a coarse live location fix on Android 15+ (minSdk 35) with a 10s indoor timeout,
     * executing all LocationManager queries off the Main Thread and falling back cleanly to a
     * recent cached fix or an actionable error message.
     */
    @SuppressLint("MissingPermission")
    fun requestCurrentLocation(
        context: Context,
        onLocation: (Location) -> Unit,
        onError: (String) -> Unit,
    ) {
        cancelActiveGps()
        val mySeq = requestSeq.incrementAndGet()
        val appCtx = context.applicationContext

        ioExecutor.execute {
            if (requestSeq.get() != mySeq) return@execute

            val hasCoarse = ContextCompat.checkSelfPermission(
                appCtx,
                Manifest.permission.ACCESS_COARSE_LOCATION,
            ) == PackageManager.PERMISSION_GRANTED
            if (!hasCoarse) {
                if (requestSeq.get() == mySeq) {
                    onError("Location denied. Pick a city below!")
                }
                return@execute
            }

            val lm = appCtx.getSystemService(LocationManager::class.java)
            if (lm == null) {
                if (requestSeq.get() == mySeq) {
                    onError("Location service unavailable. Pick a city below!")
                }
                return@execute
            }

            val nowElapsedNs = SystemClock.elapsedRealtimeNanos()
            val cached = getLastKnownLocation(lm, nowElapsedNs)
            if (cached != null) {
                val ageNs = nowElapsedNs - cached.elapsedRealtimeNanos
                if (ageNs in 0L until FAST_CACHE_MAX_AGE_NS) {
                    if (requestSeq.get() == mySeq) onLocation(cached)
                    return@execute
                }
            }

            val hasFineLocation = ContextCompat.checkSelfPermission(
                appCtx,
                Manifest.permission.ACCESS_FINE_LOCATION,
            ) == PackageManager.PERMISSION_GRANTED
            val provider = when {
                lm.isProviderEnabled(LocationManager.FUSED_PROVIDER) -> LocationManager.FUSED_PROVIDER
                lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
                hasFineLocation && lm.isProviderEnabled(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
                else -> null
            }
            if (provider != null) {
                val resolved = AtomicBoolean(false)
                val cancel = CancellationSignal()
                var timeoutFuture: ScheduledFuture<*>? = null
                fun cleanupPendingGps() {
                    resolved.set(true)
                    val tf = timeoutFuture
                    synchronized(stateLock) {
                        if (activeGpsCancel === cancel) {
                            activeGpsCancel = null
                            activeGpsTimeout = null
                        } else if (tf != null && activeGpsTimeout === tf) {
                            activeGpsTimeout = null
                        }
                    }
                    tf?.cancel(false)
                    runCatching { cancel.cancel() }
                }
                try {
                    val scheduled = timeoutScheduler.schedule({
                        if (resolved.compareAndSet(false, true)) {
                            synchronized(stateLock) {
                                if (activeGpsCancel === cancel) {
                                    activeGpsCancel = null
                                    activeGpsTimeout = null
                                }
                            }
                            runCatching { cancel.cancel() }
                            if (requestSeq.get() == mySeq) {
                                if (cached != null) {
                                    onLocation(cached)
                                } else {
                                    onError("Location timed out indoors. Pick a city below!")
                                }
                            }
                        }
                    }, 10L, TimeUnit.SECONDS)
                    timeoutFuture = scheduled

                    synchronized(stateLock) {
                        if (requestSeq.get() != mySeq) {
                            resolved.set(true)
                            scheduled.cancel(false)
                            runCatching { cancel.cancel() }
                            return@execute
                        }
                        activeGpsCancel = cancel
                        activeGpsTimeout = scheduled
                    }

                    lm.getCurrentLocation(provider, cancel, ioExecutor) { loc ->
                        if (!resolved.compareAndSet(false, true)) return@getCurrentLocation
                        synchronized(stateLock) {
                            if (activeGpsCancel === cancel) activeGpsCancel = null
                            if (activeGpsTimeout === scheduled) activeGpsTimeout = null
                        }
                        scheduled.cancel(false)
                        if (requestSeq.get() != mySeq) return@getCurrentLocation
                        if (loc != null && isValidCoords(loc)) {
                            onLocation(loc)
                        } else if (cached != null) {
                            onLocation(cached)
                        } else {
                            onError("Could not get location fix. Enable Location or pick a city!")
                        }
                    }
                    return@execute
                } catch (_: SecurityException) {
                    cleanupPendingGps()
                    if (requestSeq.get() == mySeq) {
                        onError("Location denied. Pick a city below!")
                    }
                    return@execute
                } catch (_: Throwable) {
                    cleanupPendingGps()
                    // Fall through to cached fallback
                }
            }

            if (requestSeq.get() != mySeq) return@execute
            if (cached != null) {
                onLocation(cached)
            } else {
                onError("Turn on Device Location or pick a city below!")
            }
        }
    }

    private fun isValidCoords(loc: Location): Boolean {
        return loc.latitude.isFinite() &&
            loc.longitude.isFinite() &&
            loc.latitude in -90.0..90.0 &&
            loc.longitude in -180.0..180.0
    }

    @SuppressLint("MissingPermission")
    private fun getLastKnownLocation(lm: LocationManager, nowElapsedNs: Long): Location? {
        val providers = listOf(
            LocationManager.FUSED_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
            LocationManager.GPS_PROVIDER,
            LocationManager.PASSIVE_PROVIDER,
        )
        var best: Location? = null
        for (p in providers) {
            try {
                if (!lm.isProviderEnabled(p)) continue
                val loc = lm.getLastKnownLocation(p) ?: continue
                if (!isValidCoords(loc) || !loc.hasAccuracy() || loc.accuracy <= 0f) continue
                val ageNs = nowElapsedNs - loc.elapsedRealtimeNanos
                if (ageNs < 0L || ageNs > FALLBACK_CACHE_MAX_AGE_NS) continue
                if (best == null || loc.accuracy < best.accuracy) {
                    best = loc
                }
            } catch (_: Throwable) {
            }
        }
        return best
    }
}
