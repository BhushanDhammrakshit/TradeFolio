# Tradefolio

Use Node.js 24.11 or later. Run `npm start` and open http://127.0.0.1:3000. No install or build is needed. Without a password the server binds only to loopback. Keep this mode private and away from reverse proxies.

Choose Sign up and enter an email and a password of at least 12 characters. Each account has separate trades and screenshots. Sessions expire after 24 hours. There is no email verification or password reset service. Local signup needs no code.

The first visit to an empty journal previews sample data for the previous month. Click Exit or log your first real trade. The preview never writes its trades to SQLite.

## Deploy as one web app

Extract the zip to the application root. Choose a Node 24 runtime and the startup command `npm start`. Use one instance. Set these environment variables in the host settings before publishing.

- JOURNAL_PASSWORD enables external listening and acts as a signup code. Configure HTTPS at the host before using this mode. The previous shared HTTP Basic login is replaced by individual accounts. Use a fresh signup code for deployment.
- DATA_DIR — absolute path to a persistent writable volume supporting SQLite file locking, outside the deployment directory. On Azure App Service Linux with persistent /home enabled, use /home/data/tradefolio. Local default is ./data.
- PORT — use the port supplied by the platform, otherwise 3000.

Serve at the domain root. Allow request bodies up to 36 MB for five 5 MB images encoded as JSON. Back up the journal.sqlite file while the app is stopped. Restore by placing the saved file in DATA_DIR while stopped. CSV exports contain trade details for the selected period, excluding images, and ignore the search box.

## Calculations

Enter one closed trade per record using its closing date. Select Profit or Loss and enter a positive amount after fees to override price calculations. Fees are recorded separately and never deducted again from this amount. Otherwise, supply both prices. Calculated net P&L is the signed price change times quantity minus total fees, rounded to cents. Use units including any contract multiplier. Split partial exits into separate rows and allocate fees once. Use one currency throughout. The browser currency selector changes display only. Win rate counts profitable trades divided by all trades including break-even trades. Profit factor divides total positive net results by absolute total negative net results. The cumulative chart begins at zero for each period.

Run `npm test` for API tests. Optional browser verification requires Edge and Playwright (`npm install --no-save playwright@1.57.0`, then `node browser-check.mjs`).

## Upgrading an existing database

Back up the database first. Trades saved before accounts were introduced stay unassigned. To associate them with an account, create the account, stop the app, then run the following command locally from the project directory with the correct DATA_DIR and account email. Restart the app afterward. This only assigns previously unowned trades.

    node assign-legacy.js owner@example.com
