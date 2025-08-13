const axios = require('axios');
const logger = require('../utils/logger');
const reelConfigService = require('./reelConfigService');

class InstagramService {
  constructor() {
    this.accessToken = process.env.PAGE_ACCESS_TOKEN;
    this.instagramDmToken = process.env.INSTAGRAM_DM_TOKEN;
    this.instagramAccountId = process.env.INSTAGRAM_ACCOUNT_ID;
    this.facebookPageId = process.env.FACEBOOK_PAGE_ID;
    this.appId = process.env.FACEBOOK_APP_ID;
    this.appSecret = process.env.FACEBOOK_APP_SECRET;
    this.baseUrl = 'https://graph.facebook.com/v19.0';

    // Log configuration on startup
    logger.info('Instagram Service Configuration:', {
      baseUrl: this.baseUrl,
      accountId: this.instagramAccountId,
      hasToken: !!this.accessToken,
      hasDmToken: !!this.instagramDmToken,
      hasAppId: !!this.appId
    });
  }

  async validateAccessToken() {
    try {
      const response = await axios.get(`${this.baseUrl}/debug_token`, {
        params: {
          input_token: this.accessToken,
          access_token: `${this.appId}|${this.appSecret}`
        }
      });

      if (response.data.data.is_valid) {
        logger.info('Access token is valid', {
          expiresAt: new Date(response.data.data.expires_at * 1000).toISOString()
        });
        return true;
      } else {
        logger.error('Access token is invalid', response.data.data);
        return false;
      }
    } catch (error) {
      logger.error('Error validating access token:', error.response?.data || error.message);
      return false;
    }
  }

  async generateLongLivedToken(shortLivedToken) {
    try {
      const response = await axios.get(`${this.baseUrl}/oauth/access_token`, {
        params: {
          grant_type: 'fb_exchange_token',
          client_id: this.appId,
          client_secret: this.appSecret,
          fb_exchange_token: shortLivedToken
        }
      });

      logger.info('Successfully generated long-lived token');
      return response.data.access_token;
    } catch (error) {
      logger.error('Error generating long-lived token:', error.response?.data || error.message);
      throw error;
    }
  }

  async getAccountInfo() {
    try {
      // Validate token before making the request
      const isValid = await this.validateAccessToken();
      if (!isValid) {
        throw new Error('Invalid access token');
      }

      const response = await axios.get(`${this.baseUrl}/${this.instagramAccountId}`, {
        params: {
          fields: 'username,profile_picture_url,followers_count,media_count',
          access_token: this.accessToken
        }
      });
      logger.info('Successfully fetched Instagram account info');
      return response.data;
    } catch (error) {
      logger.error('Error fetching Instagram account info:', error.response?.data || error.message);
      throw error;
    }
  }

  async getReels() {
    try {
      const response = await axios.get(`${this.baseUrl}/${this.instagramAccountId}/media`, {
        params: {
          fields: 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp',
          access_token: this.accessToken
        }
      });

      // Filter for video media types (reels)
      const reels = response.data.data.filter(media => media.media_type === 'VIDEO');
      logger.info(`Successfully fetched ${reels.length} reels`);
      return reels;
    } catch (error) {
      logger.error('Error fetching reels:', error.response?.data || error.message);
      throw error;
    }
  }

  async sendDirectMessage(recipientId, message) {
    try {
      logger.info('Attempting to send direct message', {
        recipientId,
        timestamp: new Date().toISOString()
      });

      // Use the Instagram Graph API endpoint for DMs
      const response = await axios.post(
        'https://graph.instagram.com/v21.0/me/messages',
        {
          message: JSON.stringify({ text: message }),
          recipient: JSON.stringify({ id: recipientId })
        },
        {
          headers: {
            'Authorization': `Bearer ${this.instagramDmToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      logger.info('Successfully sent direct message', {
        messageId: response.data.message_id,
        recipientId
      });
      return response.data;
    } catch (error) {
      const errorData = error.response?.data?.error || {};
      logger.error('Error sending direct message:', {
        error: errorData,
        timestamp: new Date().toISOString()
      });

      // Check if the error is due to missing permissions
      if (errorData.code === 190) {
        logger.error('Invalid Instagram access token. Please ensure you have a valid Instagram access token with messaging permissions.');
      }

      throw error;
    }
  }

  getResponseForKeywords(comment) {
    const lowerComment = comment.toLowerCase();
    
    if (lowerComment.includes('ebook')) {
      return 'Thanks for your interest in our ebook! Here\'s your exclusive link to download it: [EBOOK_LINK]';
    }
    
    if (lowerComment.includes('discount')) {
      return 'Thank you for asking about our discounts! Use code SPECIAL20 for 20% off your next purchase.';
    }
    
    if (lowerComment.includes('webinar')) {
      return 'Interested in our webinars? Here\'s the link to our upcoming sessions: [WEBINAR_LINK]';
    }
    
    return 'Thank you for your comment! We appreciate your engagement with our content. Let us know if you have any questions!';
  }

  async replyToComment(commentId, message) {
    try {
      logger.info(`Attempting to reply to comment ${commentId}`);
      
      // Reply to the comment
      const response = await axios.post(`${this.baseUrl}/${commentId}/replies`, {
        message: message
      }, {
        params: {
          access_token: this.accessToken
        }
      });
      
      logger.info('Successfully replied to comment');
      return response.data;
    } catch (error) {
      logger.error('Error replying to comment:', error.response?.data || error.message);
      throw error;
    }
  }

  async handleComment(comment) {
    try {
      logger.info('Handling comment', {
        commentId: comment.id,
        mediaId: comment.media.id,
        from: comment.from ? comment.from.id : 'unknown'
      });

      // Check if this is a reel
      const mediaResponse = await axios.get(`${this.baseUrl}/${comment.media.id}`, {
        params: {
          fields: 'media_type',
          access_token: this.accessToken
        }
      });

      const isReel = mediaResponse.data.media_type === 'VIDEO';

      // Only proceed if this is a reel AND it is selected/configured in the UI
      if (isReel) {
        const reelConfig = reelConfigService.getReelConfig(comment.media.id);
        if (reelConfig) {
          // Reply to the comment
          await this.replyToComment(comment.id, reelConfig.autoReply);
          logger.info('Replied to comment successfully', { commentId: comment.id });

          // Try to send a DM if we have the commenter's ID
          if (comment.from && comment.from.id) {
            try {
              await this.sendDirectMessage(comment.from.id, 'Thanks for commenting! I noticed your comment and wanted to reach out directly.');
              logger.info('Sent DM to commenter', { commenterId: comment.from.id });
            } catch (dmError) {
              logger.error('Failed to send DM to commenter:', dmError.response?.data || dmError.message);
            }
          }
        } else {
          logger.info('Reel is not selected/configured for auto-reply. Skipping reply and DM.', { mediaId: comment.media.id });
        }
      } else {
        logger.info('Media is not a reel. Skipping reply and DM.', { mediaId: comment.media.id });
      }

      return true;
    } catch (error) {
      logger.error('Error handling comment:', error.response?.data || error.message);
      throw error;
    }
  }
}

module.exports = new InstagramService(); 