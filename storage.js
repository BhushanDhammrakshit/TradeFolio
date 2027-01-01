import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
const {
  NEON_STORAGE_ENDPOINT,
  NEON_STORAGE_REGION: region,
  NEON_STORAGE_BUCKET: Bucket,
  NEON_STORAGE_ACCESS_KEY_ID: accessKeyId,
  NEON_STORAGE_SECRET_ACCESS_KEY: secretAccessKey,
} = process.env;
const branch = new URL(NEON_STORAGE_ENDPOINT);
if (
  branch.protocol !== "https:" ||
  !branch.hostname.endsWith(".neon.tech") ||
  !branch.hostname.includes(".storage.") ||
  branch.pathname !== "/" ||
  branch.username ||
  branch.password ||
  branch.search ||
  branch.hash ||
  branch.port
) {
  throw new Error(
    "Use the Neon branch Storage endpoint without a bucket or path.",
  );
}
export const endpoint = branch.origin;
const client = new S3Client({
  region,
  endpoint,
  forcePathStyle: true,
  credentials: { accessKeyId, secretAccessKey },
  requestChecksumCalculation: "WHEN_REQUIRED",
});
const types = ["image/png", "image/jpeg", "image/webp"];
export function validKey(owner, key) {
  return (
    typeof key === "string" &&
    key.startsWith("tradefolio/" + owner + "/") &&
    /^tradefolio\/\d+\/[a-f0-9-]{36}$/.test(key)
  );
}
export async function upload(owner, type, size) {
  if (
    !types.includes(type) ||
    !Number.isInteger(size) ||
    size < 1 ||
    size > 5000000
  )
    throw new RangeError();
  const key = "tradefolio/" + owner + "/" + randomUUID();
  const command = new PutObjectCommand({
    Bucket,
    Key: key,
    ContentType: type,
    ContentLength: size,
  });
  const url = await getSignedUrl(client, command, {
    expiresIn: 300,
    signableHeaders: new Set(["content-type", "content-length"]),
  });
  return { key, url };
}
export async function verify(keys) {
  await Promise.all(
    keys.map(async (Key) => {
      const meta = await client.send(new HeadObjectCommand({ Bucket, Key }));
      if (
        !types.includes(meta.ContentType) ||
        !meta.ContentLength ||
        meta.ContentLength > 5000000
      )
        throw new RangeError();
    }),
  );
}
export function links(keys) {
  return Promise.all(
    keys.map(async (key) => ({
      key,
      url: await getSignedUrl(
        client,
        new GetObjectCommand({ Bucket, Key: key }),
        { expiresIn: 900 },
      ),
    })),
  );
}
export async function discard(keys) {
  await Promise.all(
    keys.map((Key) =>
      client
        .send(new DeleteObjectCommand({ Bucket, Key }))
        .catch(() => console.error("Neon Storage cleanup failed", Key)),
    ),
  );
}
