import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { digest } from "./auth";
import { transaction, log } from "./db";
const Bucket = process.env["S3_BUCKET"] ?? "evidence";
const s3 = () =>
  new S3Client({
    region: "us-east-1",
    endpoint: process.env["S3_ENDPOINT"] ?? "http://127.0.0.1:9000",
    forcePathStyle: true,
    maxAttempts: 2,
    credentials: {
      accessKeyId: process.env["S3_USER"]!,
      secretAccessKey: process.env["S3_PASSWORD"]!,
    },
  });
export async function initBucket() {
  const client = s3();
  try {
    await client.send(new HeadBucketCommand({ Bucket }));
  } catch (e) {
    if ((e as { $metadata?: { httpStatusCode: number } }).$metadata?.httpStatusCode !== 404)
      throw e;
    await client.send(new CreateBucketCommand({ Bucket }));
  }
}
export function media(bytes: Buffer) {
  if (!bytes.length || bytes.length > 20 * 1024 * 1024) return;
  const magic = bytes.subarray(0, 12).toString("hex");
  if (magic.startsWith("89504e470d0a1a0a")) return "image/png";
  if (magic.startsWith("ffd8ff")) return "image/jpeg";
  if (magic.startsWith("474946383761") || magic.startsWith("474946383961")) return "image/gif";
  if (magic.startsWith("52494646") && magic.endsWith("57454250")) return "image/webp";
  if (magic.slice(8, 16) === "66747970") return "video/mp4";
  if (magic.startsWith("1a45dfa3")) return "video/webm";
  return undefined;
}
export async function upload(
  actor: string,
  record: string,
  file: File,
  source: string,
  observed: string | null,
) {
  const bytes = Buffer.from(await file.arrayBuffer()),
    mime = media(bytes);
  if (!mime || mime !== file.type) return null;
  const id = randomUUID(),
    key = "research/" + id,
    sha = digest(bytes);
  await s3().send(
    new PutObjectCommand({ Bucket, Key: key, Body: bytes, ContentType: mime, IfNoneMatch: "*" }),
    { abortSignal: AbortSignal.timeout(30000) },
  );
  await transaction(async (db) => {
    await db.query(
      "INSERT INTO evidence(id,record_id,filename,mime,object_key,sha256,actor,source_url,observed_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [id, record, file.name.slice(0, 200), mime, key, sha, actor, source, observed],
    );
    await log(db, actor, "upload", { record, id, sha, source, observed });
  });
  return id;
}
export async function readObject(key: string, sha: string) {
  const response = await s3().send(new GetObjectCommand({ Bucket, Key: key }), {
    abortSignal: AbortSignal.timeout(30000),
  });
  const bytes = await response.Body!.transformToByteArray();
  if (digest(Buffer.from(bytes)) !== sha) throw Error("Evidence checksum mismatch");
  return bytes;
}
