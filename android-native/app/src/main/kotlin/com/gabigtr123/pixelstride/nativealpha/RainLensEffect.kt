package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Canvas
import android.graphics.RenderEffect
import android.graphics.RenderNode
import android.graphics.RuntimeShader
import kotlin.math.max

/**
 * Hardware-accelerated Android 15–18 (API 35+) AGSL RuntimeShader post-processing effect
 * rendering dramatic camera-lens raindrops directly over the gameplay world (both 2D & 3D)
 * while keeping HUD buttons and modals razor-sharp on top:
 * - Expanding splash impact rings on fresh glass hits
 * - Convex lens refraction with localized 7-tap optical defocus bokeh blur & subtle RGB dispersion
 * - Organic stick-slip gravity-sliding drips leaving pinched-off micro-beads
 * - Top-left sky specular glints, Fresnel rim highlights, and subtle lower meniscus shadows
 *
 * Gracefully falls back to direct rendering on non-hardware canvases or pure JVM tests.
 */
internal class RainLensEffect {
    private var worldNode: RenderNode? = null
    private var shader: RuntimeShader? = null
    private var shaderInitFailed = false

    fun computeParams(engine: GameEngine, outParams: FloatArray): Boolean {
        val w = engine.weatherEngine
        val isRaining = w.current == WeatherCondition.RAIN || w.current == WeatherCondition.STORM
        val activeRain = if (isRaining) w.intensity else 0f
        val lingerWet = if (w.wetness > 0.14f) (w.wetness - 0.14f) * 0.48f else 0f
        val rainAmt = max(activeRain, lingerWet).coerceIn(0f, 1f)
        val stormAmt = if (w.current == WeatherCondition.STORM) w.intensity.coerceIn(0f, 1f) else 0f
        val windNorm = (w.windVx / 140f).coerceIn(-1f, 1f)
        outParams[0] = rainAmt
        outParams[1] = stormAmt
        outParams[2] = windNorm
        return rainAmt > 0.02f
    }

    private val scratchParams = FloatArray(3)

    fun renderWithLens(
        canvas: Canvas,
        viewWidth: Int,
        viewHeight: Int,
        engine: GameEngine,
        drawWorld: (Canvas) -> Unit,
    ) {
        val active = computeParams(engine, scratchParams)
        if (!active || !canvas.isHardwareAccelerated || viewWidth <= 0 || viewHeight <= 0 || shaderInitFailed) {
            drawWorld(canvas)
            return
        }

        val rtShader = ensureShader()
        if (rtShader == null) {
            drawWorld(canvas)
            return
        }

        val node = worldNode ?: RenderNode("PixelStrideRainLens").also { worldNode = it }
        node.setPosition(0, 0, viewWidth, viewHeight)
        val recCanvas = node.beginRecording(viewWidth, viewHeight)
        try {
            drawWorld(recCanvas)
        } finally {
            node.endRecording()
        }

        rtShader.setFloatUniform("uRes", viewWidth.toFloat(), viewHeight.toFloat())
        rtShader.setFloatUniform("uRainIntensity", scratchParams[0])
        rtShader.setFloatUniform("uStormFactor", scratchParams[1])
        rtShader.setFloatUniform("uRainWind", scratchParams[2])
        rtShader.setFloatUniform("uElapsed", engine.elapsed)

        node.setRenderEffect(RenderEffect.createRuntimeShaderEffect(rtShader, "uScene"))
        canvas.drawRenderNode(node)
    }

    fun release() {
        worldNode?.setRenderEffect(null)
        worldNode?.discardDisplayList()
        worldNode = null
    }

    private fun ensureShader(): RuntimeShader? {
        shader?.let { return it }
        if (shaderInitFailed) return null
        return runCatching {
            RuntimeShader(RAIN_LENS_AGSL).also { shader = it }
        }.onFailure {
            shaderInitFailed = true
        }.getOrNull()
    }

    companion object {
        internal const val RAIN_LENS_AGSL = """
uniform shader uScene;
uniform float2 uRes;
uniform float uRainIntensity;
uniform float uStormFactor;
uniform float uRainWind;
uniform float uElapsed;

float3 hash32(float2 p) {
    float3 p3 = fract(float3(p.x, p.y, p.x) * float3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yxz + 33.33);
    return fract((p3.xxy + p3.yzz) * p3.zyx);
}

float3 sampleScene(float2 u) {
    float2 cu = clamp(u, float2(0.002), float2(0.998));
    float2 px = float2(cu.x * uRes.x, (1.0 - cu.y) * uRes.y);
    return float3(uScene.eval(px).rgb);
}

float2 staticRainSplashes(float2 uv, float t, float scale, float density) {
    float2 st = uv * scale;
    float2 id = floor(st);
    float2 gv = fract(st) - 0.5;
    float3 rnd = hash32(id + scale * 13.7);
    if (rnd.x > density) return float2(0.0);

    float2 offs = (rnd.yz - 0.5) * 0.62;
    float2 d = gv - offs;
    d.y *= 0.84;
    float dist = length(d);

    float cycle = fract(t * (0.28 + rnd.y * 0.24) + rnd.z * 7.13);
    float fadeIn = smoothstep(0.0, 0.045, cycle);
    float fadeOut = 1.0 - smoothstep(0.58, 0.96, cycle);
    float life = fadeIn * fadeOut;

    float baseR = (0.14 + rnd.z * 0.14) * (0.85 + 0.25 * smoothstep(0.0, 0.12, cycle));
    float dome = smoothstep(baseR, baseR * 0.15, dist) * life;
    float h = sqrt(max(0.0, dome)) * (0.72 + 0.35 * rnd.y);

    float impactPhase = clamp(cycle / 0.15, 0.0, 1.0);
    float splashFade = (1.0 - impactPhase) * smoothstep(0.0, 0.025, cycle);
    float ringR = baseR * (0.55 + impactPhase * 2.15);
    float ring = smoothstep(0.045, 0.0, abs(dist - ringR)) * splashFade;
    float ang = atan(d.y, d.x);
    float crown = 0.62 + 0.38 * sin(ang * 5.0 + rnd.x * 24.0);
    return float2(h, ring * crown);
}

float2 slidingDripLayer(float2 uv, float t, float scale, float windX, float density) {
    float2 grid = float2(2.0, 1.0) * scale;
    float2 st = uv * grid;
    st.y += t * 0.24;
    float2 id = floor(st);
    float3 rnd = hash32(id + scale * 31.1);
    if (rnd.x > density) return float2(0.0);

    float colShift = rnd.y * 6.28318;
    st.y += rnd.z;
    id = floor(st);
    rnd = hash32(id + scale * 31.1);
    float2 gv = fract(st) - 0.5;

    float localT = t * (0.68 + rnd.z * 0.36) + colShift;
    float dropY = -sin(localT + sin(localT + sin(localT) * 0.55)) * 0.41;
    float wiggle = (rnd.x - 0.5) * 0.55;
    float yCurve = uv.y * 16.0 + rnd.y * 12.0;
    wiggle += sin(yCurve) * pow(sin(yCurve * 0.5), 4.0) * 0.16 + windX * 0.08;
    wiggle = clamp(wiggle, -0.36, 0.36);

    float2 dropPos = (gv - float2(wiggle, dropY)) / float2(2.0, 1.0);
    float dropDist = length(dropPos * float2(1.0, 0.86));
    float mainDrop = smoothstep(0.072, 0.012, dropDist);

    float2 trailPos = (gv - float2(wiggle, t * 0.24)) / float2(2.0, 1.0);
    trailPos.y = (fract(trailPos.y * 7.5) - 0.5) / 7.5;
    float trailDist = length(trailPos);
    float aboveMask = smoothstep(-0.02, 0.03, gv.y - dropY);
    float trailFade = smoothstep(0.48, dropY, gv.y);
    float microBeads = smoothstep(0.028 * trailFade, 0.006, trailDist) * aboveMask;

    float xBand = smoothstep(0.036, 0.008, abs(gv.x - wiggle) * 0.5);
    float wetStreak = xBand * aboveMask * trailFade * 0.42;

    float height = max(sqrt(max(0.0, mainDrop)) * 1.15, microBeads * 0.68);
    return float2(height, max(microBeads, wetStreak));
}

float3 evaluateLensRain(float2 uv, float aspect, float t, float rainAmt, float stormAmt, float windX) {
    float2 p = float2((uv.x - 0.5) * aspect, uv.y - 0.5);
    float staticDens = clamp(0.48 + rainAmt * 0.34 + stormAmt * 0.16, 0.0, 0.96);
    float dripDens = clamp(0.42 + rainAmt * 0.36 + stormAmt * 0.20, 0.0, 0.95);

    float2 s1 = staticRainSplashes(p + float2(0.17, -0.09), t, 4.4, staticDens);
    float2 s2 = staticRainSplashes(p + float2(-0.31, 0.23), t * 1.28 + 3.7, 7.2, staticDens * 0.88);
    float2 d1 = slidingDripLayer(p, t, 2.35, windX, dripDens);
    float2 d2 = slidingDripLayer(p + float2(0.43, 0.19), t * 1.22 + 5.1, 3.85, windX, dripDens * (0.62 + 0.38 * stormAmt));

    float h = max(max(s1.x, s2.x * 0.85), max(d1.x, d2.x * 0.82));
    float splash = max(s1.y, s2.y * 0.85);
    float trail = max(d1.y, d2.y * 0.85);

    float centerDist = length((uv - float2(0.32, 0.62)) * float2(1.3, 1.8));
    float gameplayRelief = mix(0.62, 1.0, smoothstep(0.08, 0.42, centerDist));
    return float3(h * rainAmt * gameplayRelief, splash * rainAmt, trail * rainAmt * gameplayRelief);
}

half4 main(float2 fragCoord) {
    float2 safeRes = max(uRes, float2(1.0));
    float2 uv = float2(fragCoord.x / safeRes.x, 1.0 - fragCoord.y / safeRes.y);
    float aspect = safeRes.x / safeRes.y;
    float2 texel = float2(1.0) / safeRes;

    float3 col = float3(uScene.eval(fragCoord).rgb);
    if (uRainIntensity <= 0.02) {
        return half4(half3(col), 1.0);
    }

    float rAmt = clamp(uRainIntensity, 0.0, 1.0);
    float sAmt = clamp(uStormFactor, 0.0, 1.0);
    float3 rf0 = evaluateLensRain(uv, aspect, uElapsed, rAmt, sAmt, uRainWind);
    float dropH = rf0.x;
    float splashRing = rf0.y;
    float wetTrail = rf0.z;
    float waterMask = clamp(max(smoothstep(0.04, 0.22, dropH), max(splashRing * 0.85, wetTrail * 0.55)), 0.0, 1.0);

    float2 edgeV = (uv - 0.5) * 2.0;
    float edgeHumid = smoothstep(0.55, 1.38, length(edgeV)) * rAmt * (0.14 + 0.14 * sAmt);
    if (edgeHumid > 0.01 && waterMask < 0.85) {
        float2 mr = texel * (3.2 + 2.5 * sAmt);
        float3 mistBlur = (
            sampleScene(uv + float2( mr.x,  mr.y)) +
            sampleScene(uv + float2(-mr.x,  mr.y)) +
            sampleScene(uv + float2( mr.x, -mr.y)) +
            sampleScene(uv + float2(-mr.x, -mr.y))
        ) * 0.25;
        col = mix(col, mistBlur * float3(0.95, 0.98, 1.04), edgeHumid * (1.0 - waterMask * 0.65));
    }

    if (waterMask > 0.008) {
        float eps = 0.0026;
        float hx = evaluateLensRain(uv + float2(eps, 0.0), aspect, uElapsed, rAmt, sAmt, uRainWind).x;
        float hy = evaluateLensRain(uv + float2(0.0, eps), aspect, uElapsed, rAmt, sAmt, uRainWind).x;
        float2 n2 = clamp(float2(dropH - hx, dropH - hy) / eps * 0.065, float2(-1.0), float2(1.0));

        float borderSafe = smoothstep(0.0, 0.05, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
        float2 refractOffset = n2 * (0.052 + 0.022 * sAmt) * borderSafe;
        float2 refrUv = clamp(uv - refractOffset, float2(0.002), float2(0.998));

        float blurPx = (4.8 + dropH * 5.2 + splashRing * 4.5 + wetTrail * 2.2) * (0.85 + 0.35 * sAmt);
        float2 br = texel * blurPx;
        float3 cCenter = float3(
            sampleScene(refrUv - refractOffset * 0.09).r,
            sampleScene(refrUv).g,
            sampleScene(refrUv + refractOffset * 0.09).b
        );
        float3 blurSum = cCenter * 0.22;
        blurSum += sampleScene(refrUv + float2( br.x, 0.0)) * 0.13;
        blurSum += sampleScene(refrUv + float2(-br.x, 0.0)) * 0.13;
        blurSum += sampleScene(refrUv + float2( br.x * 0.5,  br.y * 0.866)) * 0.13;
        blurSum += sampleScene(refrUv + float2(-br.x * 0.5,  br.y * 0.866)) * 0.13;
        blurSum += sampleScene(refrUv + float2( br.x * 0.5, -br.y * 0.866)) * 0.13;
        blurSum += sampleScene(refrUv + float2(-br.x * 0.5, -br.y * 0.866)) * 0.13;

        float3 N3 = normalize(float3(n2 * 1.45, 0.72));
        float3 L3 = normalize(float3(-0.48, 0.72, 0.50));
        float spec = pow(max(dot(N3, L3), 0.0), 18.0) * smoothstep(0.08, 0.35, dropH);
        float rim = pow(clamp(length(n2), 0.0, 1.0), 1.6) * smoothstep(0.04, 0.26, dropH);
        float meniscusShadow = clamp(-n2.y, 0.0, 1.0) * smoothstep(0.08, 0.30, dropH) * 0.16;

        float3 dropCol = blurSum * (1.03 - meniscusShadow) + float3(0.55, 0.78, 1.0) * (rim * 0.24 + spec * 0.65);
        col = mix(col, dropCol, waterMask);

        if (splashRing > 0.01) {
            col += float3(0.68, 0.88, 1.0) * splashRing * 0.40;
        }
    }

    return half4(half3(clamp(col, float3(0.0), float3(1.0))), 1.0);
}
"""
    }
}
