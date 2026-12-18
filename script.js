  const MAX_BAR_KMH = 300;
    const MAX_ACCURACY_M = 50;
    const SMOOTH_WINDOW = 3;

    let watchId = null;
    let timerInterval = null;
    let isKmh = true;
    let isMirrored = false;

    let currentSpeedMs = 0;
    let maxSpeedMs = 0;
    let totalDistanceM = 0;
    let elapsedSeconds = 0;
    let lastPos = null;
    let lastFixTime = 0;
    let currentHeading = null;
    let currentAltitude = null;
    let speedSamples = [];

    const el = {
      appCard: document.getElementById("appCard"),
      rangeLabel: document.getElementById("rangeLabel"),
      statusBadge: document.getElementById("statusBadge"),
      speedVal: document.getElementById("speedVal"),
      unitVal: document.getElementById("unitVal"),
      headingPill: document.getElementById("headingPill"),
      progressFill: document.getElementById("progressFill"),
      tickMid: document.getElementById("tickMid"),
      tickMax: document.getElementById("tickMax"),
      maxSpeedVal: document.getElementById("maxSpeedVal"),
      avgSpeedVal: document.getElementById("avgSpeedVal"),
      distanceVal: document.getElementById("distanceVal"),
      durationVal: document.getElementById("durationVal"),
      signalLabel: document.getElementById("signalLabel"),
      bars: document.querySelectorAll("#signalBars .bar"),
      accuracyVal: document.getElementById("accuracyVal"),
      altitudeVal: document.getElementById("altitudeVal"),
      lockAgeVal: document.getElementById("lockAgeVal"),
      toggleBtn: document.getElementById("toggleBtn"),
      unitBtn: document.getElementById("unitBtn"),
      mirrorBtn: document.getElementById("mirrorBtn"),
      resetBtn: document.getElementById("resetBtn"),
      liveSummary: document.getElementById("liveSummary"),
      statusText: document.getElementById("statusText")
    };

    function toDisplaySpeed(ms) { return isKmh ? ms * 3.6 : ms * 2.23694; }

    function headingToCardinal(deg) {
      const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
      return dirs[Math.round(((deg % 360) / 45)) % 8];
    }

    function formatDuration(sec) {
      const h = String(Math.floor(sec / 3600)).padStart(2, "0");
      const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
      const s = String(sec % 60).padStart(2, "0");
      return `${h}:${m}:${s}`;
    }

    function haversine(lat1, lon1, lat2, lon2) {
      const R = 6371000;
      const rad = (d) => (d * Math.PI) / 180;
      const dLat = rad(lat2 - lat1);
      const dLon = rad(lon2 - lon1);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
      return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    function updateProgress(ms) {
      const kmh = ms * 3.6;
      const pct = Math.min((kmh / MAX_BAR_KMH) * 100, 100);
      el.progressFill.style.width = `${pct}%`;
      if (kmh < 100) el.progressFill.style.backgroundColor = "#0b5ed7";
      else if (kmh < 200) el.progressFill.style.backgroundColor = "#d97706";
      else el.progressFill.style.backgroundColor = "#dc2626";
    }

    function updateSignal(accuracy) {
      el.bars.forEach((b) => (b.className = "bar"));
      el.accuracyVal.textContent = `Accuracy: \u00B1${Math.round(accuracy)} m`;
      if (accuracy <= 10) {
        el.signalLabel.textContent = "GPS Signal: Excellent";
        el.bars.forEach((b) => b.classList.add("good"));
      } else if (accuracy <= 25) {
        el.signalLabel.textContent = "GPS Signal: Good";
        for (let i = 0; i < 3; i++) el.bars[i].classList.add("good");
      } else if (accuracy <= 50) {
        el.signalLabel.textContent = "GPS Signal: Fair";
        for (let i = 0; i < 2; i++) el.bars[i].classList.add("fair");
      } else {
        el.signalLabel.textContent = "GPS Signal: Weak";
        el.bars[0].classList.add("weak");
      }
    }

    function render() {
      const unitLabel = isKmh ? "km/h" : "mph";
      const maxBar = isKmh ? MAX_BAR_KMH : Math.round(MAX_BAR_KMH * 0.621371);
      const spd = Math.round(toDisplaySpeed(currentSpeedMs));
      const maxSpd = Math.round(toDisplaySpeed(maxSpeedMs));
      const avgMs = elapsedSeconds > 0 ? totalDistanceM / elapsedSeconds : 0;
      const avgSpd = Math.round(toDisplaySpeed(avgMs));
      const dist = isKmh ? totalDistanceM / 1000 : totalDistanceM / 1609.344;

      el.rangeLabel.textContent = `Digital Scale (0 - ${maxBar} ${unitLabel})`;
      el.tickMid.textContent = Math.round(maxBar / 2);
      el.tickMax.textContent = `${maxBar}+`;
      el.speedVal.textContent = spd;
      el.unitVal.textContent = unitLabel.toUpperCase();
      el.liveSummary.textContent = `${spd} ${unitLabel}`;

      if (currentHeading !== null && !Number.isNaN(currentHeading) && currentSpeedMs > 0.8) {
        const deg = Math.round(currentHeading);
        el.headingPill.textContent = `Heading: ${headingToCardinal(deg)} · ${deg}\u00B0`;
      } else {
        el.headingPill.textContent = "Heading: --";
      }

      if (currentAltitude !== null && !Number.isNaN(currentAltitude)) {
        el.altitudeVal.textContent = `Altitude: ${Math.round(currentAltitude)} m`;
        el.altitudeVal.classList.remove("hidden");
      } else {
        el.altitudeVal.classList.add("hidden");
      }

      el.maxSpeedVal.textContent = `${maxSpd} ${unitLabel}`;
      el.avgSpeedVal.textContent = `${avgSpd} ${unitLabel}`;
      el.distanceVal.textContent = `${dist.toFixed(2)} ${isKmh ? "km" : "mi"}`;
      el.durationVal.textContent = formatDuration(elapsedSeconds);

      if (lastFixTime > 0) {
        const ageSec = Math.max(0, Math.round((Date.now() - lastFixTime) / 1000));
        el.lockAgeVal.textContent = ageSec <= 3 ? "Lock: Live" : `Lock: ${ageSec}s ago`;
      } else {
        el.lockAgeVal.textContent = "Lock: Standby";
      }

      updateProgress(currentSpeedMs);
    }

    function toggleMirror() {
      isMirrored = !isMirrored;
      document.body.classList.toggle("hud-mode", isMirrored);
      el.appCard.classList.toggle("mirrored", isMirrored);
      el.mirrorBtn.classList.toggle("active", isMirrored);
      el.mirrorBtn.setAttribute("aria-pressed", String(isMirrored));
      el.mirrorBtn.textContent = isMirrored ? "Normal View" : "Mirror HUD";
    }

    function startTracking() {
      if (!navigator.geolocation) {
        el.statusText.textContent = "Geolocation is not supported in this browser.";
        return;
      }
      el.statusBadge.textContent = "Active";
      el.statusText.textContent = "Acquiring GPS lock...";
      el.toggleBtn.textContent = "Stop Speedometer";

      if (!timerInterval) {
        timerInterval = setInterval(() => {
          elapsedSeconds += 1;
          el.durationVal.textContent = formatDuration(elapsedSeconds);
          if (lastFixTime > 0) {
            const ageSec = Math.max(0, Math.round((Date.now() - lastFixTime) / 1000));
            el.lockAgeVal.textContent = ageSec <= 3 ? "Lock: Live" : `Lock: ${ageSec}s ago`;
          }
        }, 1000);
      }

      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const { latitude, longitude, speed, heading, altitude, accuracy } = pos.coords;
          updateSignal(accuracy);
          lastFixTime = Date.now();
          currentAltitude = altitude;

          if (accuracy <= MAX_ACCURACY_M) {
            let rawMs = speed !== null && speed >= 0 ? speed : 0;
            if (lastPos && (speed === null || speed < 0)) {
              const dt = (Date.now() - lastPos.ts) / 1000;
              const d = haversine(lastPos.lat, lastPos.lon, latitude, longitude);
              if (dt > 0 && d > 2) rawMs = d / dt;
            }
            speedSamples.push(rawMs);
            if (speedSamples.length > SMOOTH_WINDOW) speedSamples.shift();
            currentSpeedMs = speedSamples.reduce((a, b) => a + b, 0) / speedSamples.length;

            if (currentSpeedMs > maxSpeedMs) maxSpeedMs = currentSpeedMs;
            if (heading !== null && !Number.isNaN(heading)) currentHeading = heading;
            if (lastPos) {
              const d = haversine(lastPos.lat, lastPos.lon, latitude, longitude);
              if (d > 2) totalDistanceM += d;
            }
            lastPos = { lat: latitude, lon: longitude, ts: Date.now() };
            el.statusText.textContent = "Live GPS tracking enabled";
          } else {
            el.statusText.textContent = `Filtered weak fix (±${Math.round(accuracy)} m)`;
          }
          render();
        },
        (err) => {
          el.statusBadge.textContent = "Error";
          el.statusText.textContent = `GPS Error: ${err.message}`;
        },
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
      );
    }

    function stopTracking() {
      if (watchId !== null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
      if (timerInterval !== null) { clearInterval(timerInterval); timerInterval = null; }
      currentSpeedMs = 0;
      speedSamples = [];
      el.statusBadge.textContent = "Paused";
      el.signalLabel.textContent = "GPS Signal: Stopped";
      el.toggleBtn.textContent = "Start Speedometer";
      el.statusText.textContent = "Tracking paused";
      render();
    }

    el.toggleBtn.addEventListener("click", () => (watchId === null ? startTracking() : stopTracking()));
    el.unitBtn.addEventListener("click", () => { isKmh = !isKmh; render(); });
    el.mirrorBtn.addEventListener("click", toggleMirror);
    el.resetBtn.addEventListener("click", () => {
      currentSpeedMs = 0; maxSpeedMs = 0; totalDistanceM = 0; elapsedSeconds = 0;
      lastPos = null; lastFixTime = 0; currentHeading = null; currentAltitude = null; speedSamples = [];
      el.accuracyVal.textContent = "Accuracy: --";
      el.lockAgeVal.textContent = "Lock: Standby";
      el.signalLabel.textContent = "GPS Signal: Standby";
      el.bars.forEach((b) => (b.className = "bar"));
      render();
    });

    render();
