const axios = require('axios');
const logger = require('../utils/logger');
const instagramService = require('./instagramService');

class CommentPollingService {
    constructor() {
        this.accessToken = process.env.PAGE_ACCESS_TOKEN;
        this.instagramAccountId = process.env.INSTAGRAM_ACCOUNT_ID;
        this.baseUrl = 'https://graph.facebook.com/v19.0';
        this.lastCommentTimestamp = new Date().toISOString();
        this.isPolling = false;
    }

    async startPolling() {
        if (this.isPolling) {
            logger.info('Comment polling is already running');
            return;
        }

        this.isPolling = true;
        logger.info('Starting comment polling service');
        
        while (this.isPolling) {
            try {
                await this.checkNewComments();
            } catch (error) {
                logger.error('Error in comment polling:', error.message);
            }
            
            // Wait for 10 seconds before next check
            await new Promise(resolve => setTimeout(resolve, 10000));
        }
    }

    stopPolling() {
        this.isPolling = false;
        logger.info('Stopped comment polling service');
    }

    async checkNewComments() {
        try {
            // First, get the media IDs
            const mediaResponse = await axios.get(`${this.baseUrl}/${this.instagramAccountId}/media`, {
                params: {
                    fields: 'id',
                    access_token: this.accessToken
                }
            });

            const mediaIds = mediaResponse.data.data.map(media => media.id);
            logger.info(`Found ${mediaIds.length} media items to check for comments`);
            
            // Then, get comments for each media
            for (const mediaId of mediaIds) {
                const commentsResponse = await axios.get(`${this.baseUrl}/${mediaId}/comments`, {
                    params: {
                        fields: 'id,text,username,timestamp,from',
                        access_token: this.accessToken
                    }
                });

                if (commentsResponse.data.data) {
                    logger.info(`Found ${commentsResponse.data.data.length} comments for media ${mediaId}`);
                    
                    for (const comment of commentsResponse.data.data) {
                        // Check if this is a new comment
                        if (new Date(comment.timestamp) > new Date(this.lastCommentTimestamp)) {
                            logger.info('New comment found through polling', {
                                commentId: comment.id,
                                mediaId: mediaId,
                                username: comment.username,
                                text: comment.text.substring(0, 20) + '...',
                                from: comment.from ? comment.from.id : 'unknown'
                            });

                            // Handle the comment
                            await instagramService.handleComment({
                                id: comment.id,
                                text: comment.text,
                                username: comment.username,
                                from: comment.from,
                                media: {
                                    id: mediaId
                                }
                            });

                            // Update last comment timestamp
                            this.lastCommentTimestamp = comment.timestamp;
                        }
                    }
                }
            }
        } catch (error) {
            logger.error('Error checking for new comments:', error.response?.data || error.message);
            throw error;
        }
    }
}

module.exports = new CommentPollingService(); 