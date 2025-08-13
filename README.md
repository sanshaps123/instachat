# Instagram Comment Bot

An automated system that listens for Instagram post comments and sends customized Direct Messages based on keyword detection.

## Features

- Webhook endpoint for Instagram comment notifications
- Automated DM responses based on keyword detection
- Customizable response messages
- Logging system for tracking comments and responses
- Secure environment variable management

## Prerequisites

- Node.js (v14 or higher)
- Instagram Business Account
- Facebook Developer Account
- Instagram Graph API access

## Setup

1. Clone the repository
2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file based on `.env.example`:
```bash
cp .env.example .env
```

4. Configure your environment variables in `.env`:
- `PAGE_ACCESS_TOKEN`: Your Instagram Graph API access token
- `VERIFY_TOKEN`: A secure random string for webhook verification
- `INSTAGRAM_ACCOUNT_ID`: Your Instagram Business Account ID
- `PORT`: The port number for the server (default: 3000)

5. Create the logs directory:
```bash
mkdir logs
```

## Usage

### Development
```bash
npm run dev
```

### Production
```bash
npm start
```

## Webhook Setup

1. Go to your Facebook Developer Console
2. Set up a webhook subscription for your app
3. Use your server's URL + '/webhook' as the callback URL
4. Use your `VERIFY_TOKEN` as the verification token
5. Subscribe to the 'comments' field

## Customizing Responses

Edit the `getResponseForKeywords` method in `src/services/instagramService.js` to modify the keyword detection and response messages.

## Logging

Logs are stored in:
- `logs/combined.log`: All logs
- `logs/error.log`: Error logs only

## Security Notes

- Keep your `.env` file secure and never commit it to version control
- Regularly rotate your `VERIFY_TOKEN`
- Monitor your logs for any suspicious activity
- Keep your dependencies updated # instachat
