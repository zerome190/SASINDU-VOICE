
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const crypto = require('crypto');
const { AccessToken, RoomServiceClient } = require('livekit-server-sdk');

const app = express();
app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

const PORT = 3000;

const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;

if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
  console.error('LiveKit environment variables are missing!');
  process.exit(1);
}

const serverUrl = LIVEKIT_URL.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:');

const roomService = new RoomServiceClient(
  serverUrl,
  LIVEKIT_API_KEY,
  LIVEKIT_API_SECRET
);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    app: 'SASINDU VOICE',
    status: 'online'
  });
});

// Create a private room
app.post('/api/rooms', async (req, res) => {
  try {
    const roomName = 'SG-' + crypto.randomBytes(4).toString('hex').toUpperCase();

    await roomService.createRoom({
      name: roomName,
      maxParticipants: 4,
      emptyTimeout: 300,
      departureTimeout: 20
    });

    res.json({
      success: true,
      roomName,
      maxParticipants: 4
    });
  } catch (error) {
    console.error('Room creation error:', error);
    res.status(500).json({ error: 'Could not create room' });
  }
});

// Generate secure participant token
app.post('/api/token', async (req, res) => {
  try {
    const { roomName, identity } = req.body;

    if (
      typeof roomName !== 'string' ||
      !/^SG-[A-F0-9]{8}$/.test(roomName) ||
      typeof identity !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,30}$/.test(identity)
    ) {
      return res.status(400).json({ error: 'Invalid room or identity' });
    }

    const rooms = await roomService.listRooms([roomName]);

    if (!rooms.length) {
      return res.status(404).json({ error: 'Room not found' });
    }

    const token = new AccessToken(
      LIVEKIT_API_KEY,
      LIVEKIT_API_SECRET,
      { identity, ttl: '10m' }
    );

    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true
    });

    const jwt = await token.toJwt();

    res.json({
      serverUrl: LIVEKIT_URL,
      participantToken: jwt
    });
  } catch (error) {
    console.error('Token error:', error);
    res.status(500).json({ error: 'Could not generate token' });
  }
});

app.listen(PORT, () => {
  console.log(`SASINDU VOICE Backend running on http://localhost:${PORT}`);
});
