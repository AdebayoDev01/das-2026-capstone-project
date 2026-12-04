import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, Chip, Paper, Stack, Typography } from '@mui/material';
import { useMyBookings } from '../hooks/useMyBookings.js';
import { formatDate, formatMoney } from '../lib/format.js';

const STATUS_COLOR = {
  paid: 'success',
  checked_in: 'success',
  pending: 'warning',
  cancelled: 'default',
  refunded: 'default',
};

function TicketQr({ token }) {
  const result = useMemo(() => {
    if (!token || typeof window.qrcode !== 'function') {
      return { image: '', error: 'QR encoder is unavailable.' };
    }

    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(token);
      qr.make();
      return { image: qr.createDataURL(5, 4), error: '' };
    } catch {
      return { image: '', error: 'Could not generate this ticket QR code.' };
    }
  }, [token]);

  if (result.error) {
    return <Alert severity="error">{result.error}</Alert>;
  }

  return (
    <Stack spacing={1} sx={{ alignItems: 'center', mt: 2 }}>
      <Box
        component="img"
        src={result.image}
        alt="QR code for this event ticket"
        sx={{ width: 220, height: 220, maxWidth: '100%' }}
      />
      <Typography variant="body2" color="text.secondary">
        Present this QR code to event staff at the entrance.
      </Typography>
    </Stack>
  );
}

export default function MyTickets() {
  const { bookings, status, error } = useMyBookings();

  return (
    <Stack spacing={3}>
      <Typography variant="h4" component="h1">
        My tickets
      </Typography>

      {status === 'loading' && <Typography role="status">Loading your tickets...</Typography>}

      {status === 'error' && (
        <Alert severity="error">Could not load your tickets. {error}</Alert>
      )}

      {status === 'empty' && (
        <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
          <Typography role="status">You have no tickets yet.</Typography>
          <Button component={RouterLink} to="/" variant="contained">
            Find an event
          </Button>
        </Stack>
      )}

      {status === 'ready' && (
        <Stack component="ul" spacing={2} sx={{ listStyle: 'none', p: 0, m: 0 }}>
          {bookings.map((b) => {
            const hasUsableTicket =
              ['paid', 'checked_in'].includes(b.status) &&
              typeof b.ticketToken === 'string' &&
              b.ticketToken.length > 0;

            return (
              <Paper key={b.reference} component="li" variant="outlined" sx={{ p: 2 }}>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={2}
                  sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="h6" component="h2">
                      {b.event.title}
                    </Typography>

                    <Typography color="text.secondary">
                      {b.event.venue}, {b.event.city} - {formatDate(b.event.startsAt)}
                    </Typography>

                    <Typography sx={{ mt: 1 }}>
                      {b.quantity} x {b.tierName} - {formatMoney(b.amountCents)}
                    </Typography>

                    <Typography variant="body2" color="text.secondary">
                      Reference <strong>{b.reference}</strong>
                    </Typography>
                  </Box>

                  <Chip
                    label={b.status}
                    color={STATUS_COLOR[b.status] ?? 'default'}
                    size="small"
                  />
                </Stack>

                {hasUsableTicket && <TicketQr token={b.ticketToken} />}

                {b.status === 'pending' && (
                  <Alert severity="warning" sx={{ mt: 2 }}>
                    Payment is pending. Your QR ticket will appear after successful payment.
                  </Alert>
                )}

                {['cancelled', 'refunded'].includes(b.status) && (
                  <Alert severity="info" sx={{ mt: 2 }}>
                    This booking is {b.status}. It cannot be used for event entry.
                  </Alert>
                )}

                {['paid', 'checked_in'].includes(b.status) && !hasUsableTicket && (
                  <Alert severity="error" sx={{ mt: 2 }}>
                    A ticket code is not available for this booking. Please contact event support.
                  </Alert>
                )}
              </Paper>
            );
          })}
        </Stack>
      )}
    </Stack>
  );
}
