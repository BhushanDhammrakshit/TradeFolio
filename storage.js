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
  R2_ACCOUNT_ID,
  R2_BUCKET: Bucket,
  R2_ACCESS_KEY_ID: accessKeyId,
  R2_SECRET_ACCESS_KEY: secretAccessKey,
} = process.env;
export const endpoint =
  "https://" + R2_ACCOUNT_ID + ".r2.cloudflarestorage.com";
const client = new S3Client({
  region: "auto",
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
        .catch(() => console.error("R2 cleanup failed", Key)),
    ),
  );
}
