import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { checkIn, listEvents } from '../api/api.js';

function formatTimestamp(value) {
  if (!value) return 'Timestamp unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function Staff() {
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState('');
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState('');
  const [ticketToken, setTicketToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const [cameraError, setCameraError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const cameraActiveRef = useRef(false);
  const busyRef = useRef(false);

  useEffect(() => {
    let mounted = true;

    async function loadEvents() {
      try {
        const result = await listEvents({ limit: 100 });
        if (!mounted) return;

        const availableEvents = result.events ?? [];
        setEvents(availableEvents);

        if (availableEvents.length === 1) {
          setEventId(availableEvents[0].id);
        }
      } catch (error) {
        if (mounted) setEventsError(error.message || 'Could not load events.');
      } finally {
        if (mounted) setEventsLoading(false);
      }
    }

    loadEvents();

    return () => {
      mounted = false;
    };
  }, []);

  function stopCamera() {
    cameraActiveRef.current = false;

    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraActive(false);
  }

  useEffect(() => {
    return () => {
      cameraActiveRef.current = false;

      if (scanTimerRef.current) {
        clearTimeout(scanTimerRef.current);
      }

      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function submitTicket(rawToken) {
    const token = rawToken.trim();

    if (!eventId) {
      setOutcome({ type: 'error', message: 'Select an event before checking in a ticket.' });
      return;
    }

    if (!token) {
      setOutcome({ type: 'error', message: 'Enter or scan a ticket QR code first.' });
      return;
    }

    if (busyRef.current) return;

    busyRef.current = true;
    setBusy(true);
    setOutcome(null);
    stopCamera();

    try {
      const result = await checkIn({ eventId, ticketToken: token });
      setOutcome({ type: 'success', data: result });
      setTicketToken('');
    } catch (error) {
      if (error.code === 'ALREADY_CHECKED_IN') {
        setOutcome({
          type: 'duplicate',
          message: error.message,
          checkedInAt: error.details?.checkedInAt,
        });
      } else {
        setOutcome({
          type: 'error',
          message: error.message || 'The ticket could not be checked in.',
        });
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function startCamera() {
    setCameraError('');
    setOutcome(null);

    if (!eventId) {
      setCameraError('Select an event before starting the scanner.');
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is unavailable. Use manual ticket entry instead.');
      return;
    }

    if (typeof window.BarcodeDetector !== 'function') {
      setCameraError(
        'This browser does not support built-in QR scanning. Use manual ticket entry or try a supported browser.'
      );
      return;
    }

    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });

      streamRef.current = stream;

      if (!videoRef.current) {
        stopCamera();
        return;
      }

      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      cameraActiveRef.current = true;
      setCameraActive(true);

      async function scanFrame() {
        if (!cameraActiveRef.current || !videoRef.current) return;

        try {
          const codes = await detector.detect(videoRef.current);
          const value = codes.find((code) => code.rawValue)?.rawValue;

          if (value) {
            setTicketToken(value);
            await submitTicket(value);
            return;
          }
        } catch {
          // A frame may not be ready yet; continue scanning.
        }

        if (cameraActiveRef.current) {
          scanTimerRef.current = setTimeout(scanFrame, 250);
        }
      }

      scanFrame();
    } catch (error) {
      stopCamera();
      setCameraError(
        error.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access or use manual entry.'
          : error.message || 'Could not start the camera.'
      );
    }
  }

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Event check-in
        </Typography>
        <Typography color="text.secondary">
          Scan or enter a paid attendee ticket to validate entry.
        </Typography>
      </Box>

      {eventsError && <Alert severity="error">{eventsError}</Alert>}

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack spacing={2}>
          <Typography variant="h6" component="h2">
            1. Select event
          </Typography>

          {eventsLoading ? (
            <CircularProgress size={28} />
          ) : (
            <FormControl fullWidth>
              <InputLabel id="checkin-event-label">Event</InputLabel>
              <Select
                labelId="checkin-event-label"
                id="checkin-event"
                value={eventId}
                label="Event"
                onChange={(event) => {
                  setEventId(event.target.value);
                  setOutcome(null);
                  stopCamera();
                }}
              >
                {events.map((event) => (
                  <MenuItem key={event.id} value={event.id}>
                    {event.title}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}

          {!eventsLoading && events.length === 0 && !eventsError && (
            <Alert severity="info">
              No published events are currently available for check-in.
            </Alert>
          )}
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack spacing={2}>
          <Typography variant="h6" component="h2">
            2. Scan attendee QR code
          </Typography>

          <Button
            variant="contained"
            onClick={cameraActive ? stopCamera : startCamera}
            disabled={busy || eventsLoading || events.length === 0}
          >
            {cameraActive ? 'Stop camera' : 'Start camera scanner'}
          </Button>

          {cameraError && <Alert severity="warning">{cameraError}</Alert>}

          <Box
            sx={{
              display: cameraActive ? 'block' : 'none',
              width: '100%',
              maxWidth: 480,
              mx: 'auto',
              overflow: 'hidden',
              borderRadius: 2,
              backgroundColor: 'black',
            }}
          >
            <video
              ref={videoRef}
              muted
              playsInline
              style={{ width: '100%', display: 'block' }}
            />
          </Box>

          <Typography variant="body2" color="text.secondary">
            Camera scanning requires browser permission and a secure context (HTTPS or localhost).
            If scanning is unavailable, enter the ticket token below.
          </Typography>
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack
          component="form"
          spacing={2}
          onSubmit={(event) => {
            event.preventDefault();
            submitTicket(ticketToken);
          }}
        >
          <Typography variant="h6" component="h2">
            3. Manual ticket entry
          </Typography>

          <TextField
            label="Ticket token"
            value={ticketToken}
            onChange={(event) => setTicketToken(event.target.value)}
            multiline
            minRows={3}
            fullWidth
            placeholder="Paste the complete ticket token here"
          />

          <Button
            type="submit"
            variant="contained"
            disabled={busy || !eventId || !ticketToken.trim()}
          >
            {busy ? 'Validating ticket...' : 'Validate and check in'}
          </Button>
        </Stack>
      </Paper>

      {outcome?.type === 'success' && (
        <Alert severity="success">
          <Typography fontWeight="bold">Entry approved</Typography>
          Ticket reference: {outcome.data.reference}
          <br />
          Checked in: {formatTimestamp(outcome.data.checkedInAt)}
        </Alert>
      )}

      {outcome?.type === 'duplicate' && (
        <Alert severity="warning">
          <Typography fontWeight="bold">Ticket already used — entry denied</Typography>
          {outcome.message}
          <br />
          First check-in: {formatTimestamp(outcome.checkedInAt)}
        </Alert>
      )}

      {outcome?.type === 'error' && (
        <Alert severity="error">
          <Typography fontWeight="bold">Entry not approved</Typography>
          {outcome.message}
        </Alert>
      )}
    </Stack>
  );
}
