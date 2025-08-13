const logger = require('../utils/logger');

class ReelConfigService {
  constructor() {
    // In-memory storage for reel configurations
    this.reelConfigs = new Map();
  }

  setReelConfig(reelId, config) {
    this.reelConfigs.set(reelId, config);
    logger.info('Reel configuration updated', { reelId, config });
  }

  getReelConfig(reelId) {
    return this.reelConfigs.get(reelId);
  }

  removeReelConfig(reelId) {
    this.reelConfigs.delete(reelId);
    logger.info('Reel configuration removed', { reelId });
  }

  getAllReelConfigs() {
    return Array.from(this.reelConfigs.entries()).map(([reelId, config]) => ({
      reelId,
      ...config
    }));
  }
}

module.exports = new ReelConfigService(); 