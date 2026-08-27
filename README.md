# ICLR 2027 deadline countdown — living weather

A dependency-free countdown to 26 September 2026 at 14:00 in Paris, with a
slow deterministic weather system. Rain fronts, clearings, storms, lightning,
fog, condensation, and flooding evolve over many hours and remain consistent
after a reload. Nearby strikes can interrupt the countdown display, floodwater
reflects it, and severe fronts become subtly more likely as the deadline nears.
The final week has its own rising brutality curve, culminating in persistently
heavy, highly electrical storms over the final 48 hours.
At zero, a final strike cuts the power before the weather permanently clears
into a quiet sunrise; later visitors see the bright aftermath immediately.

Open `index.html` directly in a browser, or run a local server from this folder:

```sh
python3 -m http.server 8000
```

Then visit <http://localhost:8000>.

For visual testing, append `?weather=calm`, `?weather=sun`, `?weather=rain`,
`?weather=storm`, `?weather=flood`, `?weather=extreme`, or `?weather=sunrise`
to the URL. Without a parameter, weather follows the real-time multi-hour
simulation.
