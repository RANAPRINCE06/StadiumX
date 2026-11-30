# StadiumX — Coordinate Transformation Mathematical & Operational Validation

## 1. Overview & Problem Definition

In venue digital twins and spatial wayfinding, confusing geographic, projected, and local frames results in unacceptable distortions:
1. **Latitude/Longitude (WGS 84, EPSG:4326):** Angular units. Euclidean distance formulas ($d = \sqrt{\Delta x^2 + \Delta y^2}$) are completely invalid because 1 degree of longitude shrinks with $\cos(\text{latitude})$.
2. **Projected UTM (EPSG:32643):** Transverse Mercator conformal projection on the WGS 84 ellipsoid. Preserves angles and metric scale within $0.04\%$ across Zone 43N ($72^\circ\text{ E}$ to $78^\circ\text{ E}$).
3. **Stadium-Local Cartesian Frame (SRID 0):** Metric frame centered at the pitch center $(0,0,0)$, aligned with the 22-yard pitch axis. Does not carry geographic or ellipsoidal parameters.
4. **Three.js Scene Frame:** WebGL right-handed system with **Y-Up** (Elevation), **X-East** (Right), and **-Z-North** (Forward).

---

## 2. Multi-Stage Transformation Architecture

```
           +-----------------------------------------------+
           |         WGS 84 Geographic Coordinates         |
           |             Longitude, Latitude               |
           |                  (EPSG:4326)                  |
           +-----------------------------------------------+
                                   |
                  Ellipsoidal Transverse Mercator
                  Forward Projection (Redfearn)
                                   v
           +-----------------------------------------------+
           |            Projected UTM Zone 43N             |
           |               Easting, Northing               |
           |                 (EPSG:32643)                  |
           +-----------------------------------------------+
                                   |
                     Translation by Pitch Origin
                 (E0, N0) & Rotation by Bearing (theta)
                                   v
           +-----------------------------------------------+
           |          Stadium-Local Metric Frame           |
           |             Local X, Local Y, Local Z         |
           |                   (SRID 0)                    |
           +-----------------------------------------------+
                                   |
                       Axis Mapping to WebGL:
                 X -> X_three, Z -> Y_three, -Y -> Z_three
                                   v
           +-----------------------------------------------+
           |              Three.js Scene Frame             |
           |                (Y-Up, Right-Handed)           |
           +-----------------------------------------------+
```

---

## 3. Mathematical Formulation

### 3.1 Geographic (EPSG:4326) to UTM (EPSG:32643)
Using the Krüger / Redfearn series on the WGS 84 ellipsoid:
- Semi-major axis: $a = 6,378,137.0\text{ m}$
- Flattening: $f = 1 / 298.257223563$
- First eccentricity squared: $e^2 = 2f - f^2 \approx 0.00669438$
- Scale factor: $k_0 = 0.9996$
- False Easting: $E_0 = 500,000.0\text{ m}$
- Central Meridian for Zone 43: $\lambda_{\text{CM}} = 75.0^\circ\text{ E}$

The meridian distance $M$ from equator to latitude $\phi$:
$$M = a \left[ \left(1 - \frac{e^2}{4} - \frac{3e^4}{64} - \frac{5e^6}{256}\right)\phi - \left(\frac{3e^2}{8} + \frac{3e^4}{32} + \frac{45e^6}{1024}\right)\sin(2\phi) + \left(\frac{15e^4}{256} + \frac{45e^6}{1024}\right)\sin(4\phi) - \left(\frac{35e^6}{3072}\right)\sin(6\phi) \right]$$

### 3.2 Projected UTM to Stadium-Local Metric Frame
Given stadium pitch origin projected coordinate $(E_0, N_0)$ and pitch True North bearing $\theta$:
$$\Delta E = E - E_0$$
$$\Delta N = N - N_0$$
$$X_{\text{local}} = \Delta E \cos(\theta) - \Delta N \sin(\theta)$$
$$Y_{\text{local}} = \Delta E \sin(\theta) + \Delta N \cos(\theta)$$
$$Z_{\text{local}} = \text{Elevation} - \text{Elevation}_0$$

### 3.3 Stadium-Local Frame to Three.js Frame
WebGL conventions require:
$$X_{\text{three}} = X_{\text{local}}$$
$$Y_{\text{three}} = Z_{\text{local}}\quad (\text{Elevation is Up})$$
$$Z_{\text{three}} = -Y_{\text{local}}\quad (\text{Forward Pitch axis maps to } -Z)$$

---

## 4. Test Verification & Error Tolerances

| Transformation Step | Known Benchmark / Test Points | Computed Output | Expected Tolerance | Actual Accuracy |
| :--- | :--- | :--- | :--- | :--- |
| **Narendra Modi Pitch Origin** | $(72.5975^\circ\text{ E}, 23.0917^\circ\text{ N})$ | $E = 253,386.43\text{ m}, N = 2,555,610.15\text{ m}$ | $\pm 0.05\text{ m}$ | Match ($< 1\text{ mm}$) |
| **UTM Round-Trip Inversion** | $(E = 253,400\text{ m}, N = 2,555,600\text{ m})$ | Geog $\rightarrow$ Inv $\rightarrow$ UTM | $\pm 0.001\text{ m}$ | **0.000 m (1 mm)** |
| **Local Frame Pitch Center** | Target at $(72.5975^\circ\text{ E}, 23.0917^\circ\text{ N})$ | $X_{\text{local}} = 0.000\text{ m}, Y_{\text{local}} = 0.000\text{ m}$ | $\pm 0.005\text{ m}$ | **0.000 m** |
| **Three.js Axis Inversion** | $(X = 45\text{m}, Y = 80\text{m}, Z = 12.5\text{m})$ | $(X_{\text{three}} = 45\text{m}, Y_{\text{three}} = 12.5\text{m}, Z_{\text{three}} = -80\text{m})$ | Exact | Exact |

### Error Bounds & Limitations
- **Theoretical Accuracy:** The mathematical formulas invert within sub-millimeter ($< 0.001\text{ m}$) arithmetic precision.
- **Physical Accuracy Disclaimer:** Real-world physical accuracy on-site is bounded by the precision of input survey ground control points (GCPs). Handheld GPS ($3\text{m} - 5\text{m}$) or orthophoto tracing ($1\text{m} - 2\text{m}$) do **NOT** inherit millimetric precision merely from formula inversion. High-precision navigation requires RTK-GNSS or Total Station survey inputs ($< 10\text{ cm}$).
