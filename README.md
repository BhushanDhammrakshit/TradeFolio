# Tradefolio

## Vercel deployment with Neon Postgres and Neon Object Storage

The frontend and Node API deploy from this repository as one Vercel project. The database and images live outside Vercel. No local accounts, trades, or sessions are copied during deployment.

1. In Neon, choose a database and branch for production. Run [schema.sql](schema.sql) in the SQL Editor on that branch. The script creates a dedicated tradefolio schema. Use **Connect** to copy the pooled PostgreSQL URL with SSL enabled.
2. Enable Object Storage and create a **private** bucket named tradefolio-screenshots on the same Neon branch. In Connect > Storage, choose Parameters only. Use a storage credential with storage:read and storage:write scopes. Copy the values using the mapping below. The AWS labels describe S3 compatibility. No AWS account is needed. Rotate credentials before expiry.
3. Import this project's GitHub repository into Vercel. Use the directory containing vercel.json as the root. Choose Other and Node 24.x. Leave build and install commands at their defaults. The public folder is intentionally empty. The Node function serves the app and API.
4. Add these server environment variables under Project Settings > Environment Variables. Use production scope and redeploy after changes. Do not commit credentials. Use separate storage and secrets for preview deployments.

| Variable | Value |
| --- | --- |
| DATABASE_URL | Neon pooled connection string, including SSL options |
| NEON_STORAGE_ENDPOINT | AWS_ENDPOINT_URL_S3 from Connect > Storage, with https:// and no bucket path |
| NEON_STORAGE_REGION | AWS_REGION from Storage, e.g. us-east-2 for Ohio |
| NEON_STORAGE_BUCKET | tradefolio-screenshots |
| NEON_STORAGE_ACCESS_KEY_ID | AWS_ACCESS_KEY_ID from Storage |
| NEON_STORAGE_SECRET_ACCESS_KEY | AWS_SECRET_ACCESS_KEY from Storage |
| JOURNAL_PASSWORD | A long random private signup code. Each user chooses a separate password. |

5. Verify that bucket CORS allows PUT with Content-Type from the Vercel origin. See [Neon CORS](https://neon.com/docs/storage/s3-compatibility#cors). To restrict access to specific browser origins, replace the placeholder in [neon-cors.json](neon-cors.json) and apply the rules with PutBucketCors. Use a separate Neon branch and its matching credentials for previews.
6. Visit the deployed URL, sign up using the signup code and log a test trade with a screenshot. Reload, open Trade History and verify the screenshot. Delete the test trade and check that the bucket object was removed. Confirm sign-out and sign-in.

The browser uploads directly to Neon Object Storage using five-minute signed PUT links. Image previews use 15-minute signed GET links. Reopen the trade to refresh expired links. Avoid sharing these links. Interrupted uploads or failed object deletions can leave unreferenced files in Neon Object Storage. Back up both Postgres and the bucket. The in-process login throttle is per function instance. Configure a Vercel firewall rate limit for the login and signup routes before allowing broad access.

## Local use

Use Node.js 24.x and run npm ci, then npm start. Open http://127.0.0.1:3000. With DATABASE_URL and VERCEL unset the local server uses SQLite in data/journal.sqlite, including image data. Keep JOURNAL_PASSWORD unset for loopback use. Do not place this local mode behind a public proxy. Keep any existing data directory outside Git. The deployed app starts with its own accounts. Email verification and password reset are not implemented.

Run npm test to test SQLite and local PostgreSQL via PGlite. The cloud test signs sample requests and mocks storage metadata and deletion. Run node browser-check.mjs with Edge installed for the browser workflow. No live credentials are required for these tests.

## Calculations

Enter one closed trade per record using its closing date. Select Profit or Loss and enter a positive amount after fees to override price calculations. Fees are recorded separately and never deducted again from this amount. Otherwise, supply both prices. Calculated net P&L is the signed price change times quantity minus total fees, rounded to cents. Use units including any contract multiplier. Split partial exits into separate rows and allocate fees once. Choose the trade currency beside Net P&L. All amounts on a trade use that currency. Trade History and its CSV export include every currency for the selected period. Dashboard, reports and calendar totals use the selected currency without conversion. Older entries default to INR until edited. Win rate counts profitable trades divided by all trades including break-even trades. Profit factor divides total positive net results by absolute total negative net results. The cumulative chart begins at zero for each period.


For legacy SQLite journals only, assign unowned trades to an existing account after backing up the stopped app with node assign-legacy.js owner@example.com. This command does not migrate data to Neon.

