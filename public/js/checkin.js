(() => {
  'use strict';

  const eventSelect = document.getElementById('event-select');
  const eventMessage = document.getElementById('event-message');
  const cameraButton = document.getElementById('camera-button');
  const cameraMessage = document.getElementById('camera-message');
  const video = document.getElementById('camera-preview');
  const form = document.getElementById('checkin-form');
  const tokenInput = document.getElementById('ticket-token');
  const submitButton = document.getElementById('submit-button');
  const result = document.getElementById('result');

  let stream = null;
  let scanTimer = null;
  let scanning = false;
  let submitting = false;

  function getSessionToken() {
    try {
      const session = JSON.parse(localStorage.getItem('ticketing.session'));
      return typeof session?.token === 'string' ? session.token : '';
    } catch {
      return '';
    }
  }

  function showResult(message, kind = 'info') {
    result.textContent = message;
    result.dataset.kind = kind;
  }

  function stopCamera() {
    scanning = false;

    if (scanTimer) {
      clearTimeout(scanTimer);
      scanTimer = null;
    }

    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }

    video.pause();
    video.srcObject = null;
    video.style.display = 'none';
    cameraButton.textContent = 'Start camera';
  }

  async function apiRequest(path, options = {}) {
    const token = getSessionToken();

    if (!token) {
      throw new Error('You are not signed in. Sign in with your staff account first.');
    }

    const response = await fetch(path, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });

    let data = {};
    try {
      data = await response.json();
    } catch {
      // Keep the default empty response if the server did not return JSON.
    }

    if (!response.ok) {
      const error = data.error || {};
      const failure = new Error(error.message || `Request failed (${response.status})`);
      failure.code = error.code;
      failure.details = error.details;
      failure.status = response.status;
      throw failure;
    }

    return data;
  }

  async function loadEvents() {
    try {
      const data = await apiRequest('/api/events?limit=100');
      const events = data.events || [];

      eventSelect.replaceChildren();

      const firstOption = document.createElement('option');
      firstOption.value = '';
      firstOption.textContent = events.length ? 'Choose an event' : 'No published events';
      eventSelect.append(firstOption);

      for (const event of events) {
        const option = document.createElement('option');
        option.value = event.id;
        option.textContent = event.title;
        eventSelect.append(option);
      }

      eventMessage.textContent = `${events.length} published event(s) available.`;
    } catch (error) {
      eventSelect.replaceChildren();
      const option = document.createElement('option');
      option.value = '';
      option.textContent = 'Could not load events';
      eventSelect.append(option);
      eventMessage.textContent = error.message;
      showResult(error.message, 'error');
    }
  }

  function formatTimestamp(value) {
    if (!value) return 'Timestamp unavailable';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
  }

  async function submitTicket(rawToken) {
    const ticketToken = rawToken.trim();
    const eventId = eventSelect.value;

    if (!eventId) {
      showResult('Select an event before checking in a ticket.', 'error');
      return;
    }

    if (!ticketToken) {
      showResult('Enter or scan a ticket token first.', 'error');
      return;
    }

    if (submitting) return;

    submitting = true;
    submitButton.disabled = true;
    showResult('Validating ticket...');
    stopCamera();

    try {
      const data = await apiRequest('/api/checkin', {
        method: 'POST',
        body: JSON.stringify({ eventId, ticketToken }),
      });

      showResult(
        `ENTRY APPROVED\nTicket reference: ${data.reference}\nChecked in: ${formatTimestamp(data.checkedInAt)}`,
        'success'
      );
      tokenInput.value = '';
    } catch (error) {
      if (error.code === 'ALREADY_CHECKED_IN') {
        showResult(
          `ENTRY DENIED — TICKET ALREADY USED\n${error.message}\nFirst check-in: ${formatTimestamp(error.details?.checkedInAt)}`,
          'warning'
        );
      } else {
        showResult(`ENTRY NOT APPROVED\n${error.message}`, 'error');
      }
    } finally {
      submitting = false;
      submitButton.disabled = false;
    }
  }

  async function startCamera() {
    cameraMessage.textContent = '';

    if (!eventSelect.value) {
      cameraMessage.textContent = 'Select an event before starting the camera.';
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      cameraMessage.textContent = 'Camera access is unavailable. Use manual entry.';
      return;
    }

    if (typeof window.BarcodeDetector !== 'function') {
      cameraMessage.textContent =
        'This browser does not support built-in QR scanning. Use manual entry or a supported browser.';
      return;
    }

    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });

      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });

      video.srcObject = stream;
      video.style.display = 'block';
      await video.play();

      scanning = true;
      cameraButton.textContent = 'Stop camera';

      async function scanFrame() {
        if (!scanning || submitting) return;

        try {
          const codes = await detector.detect(video);
          const found = codes.find((code) => code.rawValue)?.rawValue;

          if (found) {
            tokenInput.value = found;
            await submitTicket(found);
            return;
          }
        } catch {
          // Continue when a camera frame is not ready.
        }

        if (scanning) {
          scanTimer = setTimeout(scanFrame, 250);
        }
      }

      scanFrame();
    } catch (error) {
      stopCamera();
      cameraMessage.textContent =
        error.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow access or use manual entry.'
          : error.message || 'Could not start the camera.';
    }
  }

  cameraButton.addEventListener('click', () => {
    if (scanning) {
      stopCamera();
      cameraMessage.textContent = 'Camera stopped.';
    } else {
      startCamera();
    }
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submitTicket(tokenInput.value);
  });

  eventSelect.addEventListener('change', () => {
    stopCamera();
    showResult('Event selection changed. Ready for the next ticket.');
  });

  window.addEventListener('pagehide', stopCamera);

  loadEvents();
})();
