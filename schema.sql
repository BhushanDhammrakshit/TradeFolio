CREATE SCHEMA IF NOT EXISTS tradefolio;
CREATE TABLE IF NOT EXISTS tradefolio.accounts (
 id serial PRIMARY KEY, email text UNIQUE NOT NULL, salt text NOT NULL, digest bytea NOT NULL
);
CREATE TABLE IF NOT EXISTS tradefolio.sessions (
 token text PRIMARY KEY, owner integer NOT NULL REFERENCES tradefolio.accounts(id), expires bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS tradefolio.trades (
 id serial PRIMARY KEY, body text NOT NULL, images text NOT NULL, owner integer NOT NULL REFERENCES tradefolio.accounts(id)
);
CREATE INDEX IF NOT EXISTS trade_owner ON tradefolio.trades(owner,id);
