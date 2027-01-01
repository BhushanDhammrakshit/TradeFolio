# Tradefolio

## Vercel deployment with Neon and Cloudflare R2

The frontend and Node API deploy from this repository as one Vercel project. The database and images live outside Vercel. No local accounts, trades, or sessions are copied during deployment.

1. In Neon, choose a database and branch for production. Run [schema.sql](schema.sql) in the SQL Editor on that branch. The script creates a dedicated tradefolio schema. Use **Connect** to copy the pooled PostgreSQL URL with SSL enabled.
2. Create a private Cloudflare R2 bucket in the default jurisdiction, for example tradefolio-screenshots. Keep public access disabled. Create an R2 API token with Object Read and Write access restricted to this bucket. Save its S3 Access Key ID and Secret Access Key.
3. Import this project's GitHub repository into Vercel. Use the directory containing vercel.json as the root. Choose Other and Node 24.x. Leave build and install commands at their defaults. The public folder is intentionally empty. The Node function serves the app and API.
4. Add these server environment variables under Project Settings > Environment Variables. Use production scope and redeploy after changes. Do not commit credentials. Use separate storage and secrets for preview deployments.

| Variable | Value |
| --- | --- |
| DATABASE_URL | Neon pooled connection string, including SSL options |
| R2_ACCOUNT_ID | Cloudflare account ID, not the token ID |
| R2_BUCKET | Private bucket name |
| R2_ACCESS_KEY_ID | R2 S3 Access Key ID |
| R2_SECRET_ACCESS_KEY | R2 S3 Secret Access Key |
| JOURNAL_PASSWORD | A long random private signup code. Each user chooses a separate password. |

5. In R2 > bucket > Settings > CORS policy, paste [r2-cors.json](r2-cors.json) after replacing the example origin with your exact HTTPS production origin, without a trailing slash. Include a custom domain in AllowedOrigins if used. Keep each deployment's database and bucket paired. Do not share one bucket across different databases.
6. Visit the deployed URL, sign up using the signup code and log a test trade with a screenshot. Reload, open Trade History and verify the screenshot. Delete the test trade and check that the bucket object was removed. Confirm sign-out and sign-in.

The browser uploads directly to R2 using five-minute signed PUT links. Image previews use 15-minute signed GET links. Reopen the trade to refresh expired links. Avoid sharing these links. Interrupted uploads or failed object deletions can leave unreferenced files in R2. Back up both Neon and R2. The in-process login throttle is per function instance. Configure a Vercel firewall rate limit for the login and signup routes before allowing broad access.

## Local use

Use Node.js 24.x and run npm ci, then npm start. Open http://127.0.0.1:3000. With DATABASE_URL and VERCEL unset the local server uses SQLite in data/journal.sqlite, including image data. Keep JOURNAL_PASSWORD unset for loopback use. Do not place this local mode behind a public proxy. Keep any existing data directory outside Git. The deployed app starts with its own accounts. Email verification and password reset are not implemented.

Run npm test to test SQLite and local PostgreSQL via PGlite. The cloud test signs sample requests and mocks storage metadata and deletion. Run node browser-check.mjs with Edge installed for the browser workflow. No live credentials are required for these tests.

## Calculations

Enter one closed trade per record using its closing date. Select Profit or Loss and enter a positive amount after fees to override price calculations. Fees are recorded separately and never deducted again from this amount. Otherwise, supply both prices. Calculated net P&L is the signed price change times quantity minus total fees, rounded to cents. Use units including any contract multiplier. Split partial exits into separate rows and allocate fees once. Use one currency throughout. The browser currency selector changes display only. Win rate counts profitable trades divided by all trades including break-even trades. Profit factor divides total positive net results by absolute total negative net results. The cumulative chart begins at zero for each period.


For legacy SQLite journals only, assign unowned trades to an existing account after backing up the stopped app with node assign-legacy.js owner@example.com. This command does not migrate data to Neon.
