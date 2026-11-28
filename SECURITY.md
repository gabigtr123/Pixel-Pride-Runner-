# Security Policy

## Supported Versions

Security fixes and bug fixes are actively delivered on the latest stable release:

| Version | Supported |
| :--- | :--- |
| `v4.2.x` (Latest) | ✅ Yes |
| `< v4.2.0` | ❌ No (please upgrade to the [latest release](https://github.com/gabigtr123/Pixel-Pride-Runner-/releases/latest)) |

## Privacy & Permissions

Pixel Stride is fully open-source, contains **zero ads**, **zero analytics**, and **zero third-party tracking**.
- **Internet permission:** Used strictly for optional Live Weather Sync via the free [Open-Meteo](https://open-meteo.com/) API (HTTPS only; cleartext HTTP traffic is disabled on Android).
- **Location permission (optional):** Requested only when you tap **Detect Device GPS** for local weather; coordinates are never stored remotely or shared.
- **Saves:** Stored 100% locally on your device (`SharedPreferences` on Android / `localStorage` on Web).

## Reporting a Vulnerability

If you discover a security vulnerability (such as an APK signing issue, save-import crash, or dependency vulnerability), please **do not** open a public issue with exploit details.

Instead, report it privately via **GitHub Security Advisories** (**Security → Report a vulnerability** on this repository). You can expect an initial response within 48 hours and a patched release as soon as the issue is verified.
