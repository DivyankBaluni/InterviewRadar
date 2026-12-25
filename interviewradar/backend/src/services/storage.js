import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { logger } from '../lib/logger.js';

const accessKeyId     = process.env.AWS_ACCESS_KEY_ID;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
const hasS3 = Boolean(accessKeyId && secretAccessKey && !accessKeyId.startsWith('AKIA...'));

const s3 = hasS3
  ? new S3Client({
      region: process.env.AWS_REGION ?? 'ap-south-1',
      credentials: { accessKeyId, secretAccessKey },
    })
  : null;

const BUCKET = process.env.S3_BUCKET_NAME ?? 'interviewradar-sessions';

/**
 * Upload a session transcript as JSON to S3.
 * Key: sessions/{userId}/{sessionId}.json
 */
export async function uploadTranscript(userId, sessionId, transcript) {
  if (!s3) return null;
  const key = `sessions/${userId}/${sessionId}.json`;
  try {
    await s3.send(new PutObjectCommand({
      Bucket:      BUCKET,
      Key:         key,
      Body:        JSON.stringify(transcript, null, 2),
      ContentType: 'application/json',
    }));
    logger.info({ event: 's3_upload', key });
    return key;
  } catch (err) {
    logger.error({ event: 's3_upload_fail', err: err.message });
    throw err;
  }
}

/**
 * Generate a 1-hour pre-signed URL so the frontend can fetch the transcript directly.
 */
export async function getTranscriptUrl(s3Key, expiresIn = 3600) {
  if (!s3 || !s3Key) return null;
  try {
    const url = await getSignedUrl(
      s3,
      new GetObjectCommand({ Bucket: BUCKET, Key: s3Key }),
      { expiresIn }
    );
    return url;
  } catch (err) {
    logger.error({ event: 's3_presign_fail', err: err.message });
    throw err;
  }
}
