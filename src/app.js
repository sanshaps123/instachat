require('dotenv').config();
const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const path = require('path');
const logger = require('./utils/logger');
const instagramService = require('./services/instagramService');
const reelConfigService = require('./services/reelConfigService');
const commentPollingService = require('./services/commentPollingService');

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);
const port = process.env.PORT || 3000;

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// API endpoints for Instagram data
app.get('/api/account-info', async (req, res) => {
  try {
    const accountInfo = await instagramService.getAccountInfo();
    res.json(accountInfo);
  } catch (error) {
    logger.error('Error fetching account info', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch account information' });
  }
});

app.get('/api/reels', async (req, res) => {
  try {
    const reels = await instagramService.getReels();
    res.json(reels);
  } catch (error) {
    logger.error('Error fetching reels', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch reels' });
  }
});

// Reel configuration endpoints
app.post('/api/reels/:reelId/config', (req, res) => {
  try {
    const { reelId } = req.params;
    const { autoReply } = req.body;
    
    reelConfigService.setReelConfig(reelId, { autoReply });
    
    io.emit('reel-config-updated', { reelId, autoReply });
    res.json({ success: true });
  } catch (error) {
    logger.error('Error setting reel config', { error: error.message });
    res.status(500).json({ error: 'Failed to set reel configuration' });
  }
});

app.get('/api/reels/configs', (req, res) => {
  try {
    const configs = reelConfigService.getAllReelConfigs();
    res.json(configs);
  } catch (error) {
    logger.error('Error getting reel configs', { error: error.message });
    res.status(500).json({ error: 'Failed to get reel configurations' });
  }
});

app.delete('/api/reels/:reelId/config', (req, res) => {
  try {
    const { reelId } = req.params;
    reelConfigService.removeReelConfig(reelId);
    
    io.emit('reel-config-removed', { reelId });
    res.json({ success: true });
  } catch (error) {
    logger.error('Error removing reel config', { error: error.message });
    res.status(500).json({ error: 'Failed to remove reel configuration' });
  }
});

// Token management endpoints
app.post('/api/token/validate', async (req, res) => {
    try {
        const isValid = await instagramService.validateAccessToken();
        res.json({ isValid });
    } catch (error) {
        logger.error('Error validating token:', error);
        res.status(500).json({ error: 'Failed to validate token' });
    }
});

app.post('/api/token/generate', async (req, res) => {
    try {
        const { shortLivedToken } = req.body;
        if (!shortLivedToken) {
            return res.status(400).json({ error: 'Short-lived token is required' });
        }

        const longLivedToken = await instagramService.generateLongLivedToken(shortLivedToken);
        res.json({ token: longLivedToken });
    } catch (error) {
        logger.error('Error generating long-lived token:', error);
        res.status(500).json({ error: 'Failed to generate long-lived token' });
    }
});

// Socket.IO connection handling
io.on('connection', (socket) => {
  logger.info('New client connected');
  
  socket.on('disconnect', () => {
    logger.info('Client disconnected');
  });
});

// Webhook verification endpoint
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode && token) {
    if (mode === 'subscribe' && token === process.env.VERIFY_TOKEN) {
      logger.info('Webhook verified successfully');
      res.status(200).send(challenge);
    } else {
      logger.error('Webhook verification failed');
      res.sendStatus(403);
    }
  }
});

// Webhook handler for Instagram events
app.post('/webhook', async (req, res) => {
    try {
        const { object, entry } = req.body;
        
        if (object === 'instagram') {
            for (const e of entry) {
                for (const change of e.changes) {
                    if (change.field === 'comments') {
                        const { id, text, username, media, from } = change.value;
                        
                        logger.info('Received comment webhook', {
                            commentId: id,
                            username,
                            mediaId: media.id,
                            from: from ? from.id : 'unknown'
                        });

                        // Handle the comment asynchronously
                        instagramService.handleComment({
                            id,
                            text,
                            username,
                            media,
                            from
                        }).catch(error => {
                            logger.error('Error handling comment in webhook:', error);
                        });
                    }
                }
            }
        }
        
        res.status(200).send('EVENT_RECEIVED');
    } catch (error) {
        logger.error('Error in webhook handler:', error);
        res.status(500).send('Error processing webhook');
    }
});

// Serve the dashboard
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start the server
httpServer.listen(port, () => {
    logger.info(`Server is running on port ${port}`);
    
    // Start the comment polling service
    commentPollingService.startPolling().catch(error => {
        logger.error('Failed to start comment polling service:', error);
    });
});

// Graceful shutdown
process.on('SIGTERM', () => {
    logger.info('SIGTERM received. Shutting down gracefully...');
    commentPollingService.stopPolling();
    httpServer.close(() => {
        logger.info('Server closed');
        process.exit(0);
    });
}); 