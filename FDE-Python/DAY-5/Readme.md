# AWS Serverless File Upload Projects

This repository contains two hands-on AWS serverless projects built around Amazon S3 file uploads, AWS Lambda, Python, Amazon SNS, IAM, and CloudWatch.

The projects progress from a simple event-driven notification workflow to a complete browser-based upload application using S3 presigned URLs.

---

## Projects

### Project 1: S3 Object Upload Notification System

**Business scenario:** Cloud Binary receives customer files in Amazon S3. Whenever a file is uploaded, the system automatically detects the upload, extracts object metadata, and sends an email notification to the operations team.

#### Architecture

```text
User
 |
 | Upload file
 v
Amazon S3
 |
 | ObjectCreated
 v
AWS Lambda
 |
 | Python processes metadata
 v
Amazon SNS
 |
 v
Email Notification
```

#### AWS Services

- Amazon S3
- AWS Lambda
- Python / Boto3
- Amazon SNS
- AWS IAM
- Amazon CloudWatch Logs

#### Workflow

1. A customer uploads a file such as `invoice.pdf` to Amazon S3.
2. S3 generates an `ObjectCreated` event.
3. S3 automatically invokes the Python Lambda function.
4. Lambda extracts information such as:
   - Bucket name
   - Object/file name
   - File size
   - S3 event type
   - Event timestamp
5. Lambda publishes a notification to Amazon SNS.
6. SNS sends an email notification to the subscribed operations address.
7. CloudWatch Logs can be used to verify and troubleshoot the Lambda execution.

#### Notification Lambda Functions

The Python implementation separates the business logic into three operations:

```text
extract_file_details()
        |
        v
generate_notification()
        |
        v
send_notification()
```

The main handler coordinates them:

```text
lambda_handler()
```

#### Main Learning Outcomes

- S3 event notifications
- Event-driven architecture
- AWS Lambda with Python
- Reading S3 event JSON
- Boto3 SNS integration
- Lambda environment variables
- IAM `sns:Publish` permissions
- SNS email subscriptions
- CloudWatch troubleshooting

---

## Project 2: Web-Based S3 File Upload and SNS Notification System

Project 2 extends Project 1 by adding a browser-based upload application.

Instead of giving a browser AWS credentials, the application calls a Lambda Function URL to request a short-lived S3 presigned PUT URL. The browser then uploads the file directly to the private S3 bucket.

After the upload, S3 invokes the notification Lambda and SNS sends an email.

### Complete Architecture

```text
Customer
   |
   | Select / drag file
   v
Web Application
index.html + style.css + script.js
   |
   | POST file metadata
   v
Lambda Function URL
   |
   v
Upload URL Generator Lambda
   |
   | Generate presigned PUT URL
   v
Browser
   |
   | PUT file directly to S3
   v
Amazon S3
uploads/
   |
   | ObjectCreated
   v
Notification Lambda
   |
   | sns:Publish
   v
Amazon SNS
   |
   v
Email Notification
```

---

## Project 2 Frontend

The frontend consists of:

```text
aws-lambda-s3/
|-- index.html
|-- style.css
`-- script.js
```

### `index.html`

Provides the page structure:

- Upload heading
- Drag-and-drop area
- File browser
- Selected file list
- Upload button
- Clear button
- Upload status

### `style.css`

Provides the application styling:

- Dark UI
- Drag-and-drop upload area
- File cards
- Progress bars
- Success and error states
- Responsive layout

### `script.js`

Controls the application workflow:

```text
Select file
    |
    v
Validate file
    |
    v
Request presigned URL
    |
    v
Receive uploadUrl
    |
    v
PUT file directly to S3
    |
    v
Display upload result
```

For local development the application can be served using the VS Code Live Server extension, for example:

```text
http://127.0.0.1:5500/aws-lambda-s3/index.html
```

---

## Project 2 Upload URL Lambda

Example Lambda name:

```text
cloudbinary-upload-url-generator
```

### Environment Variables

```text
BUCKET_NAME=<your-s3-bucket>
UPLOAD_PREFIX=uploads/
MAX_BYTES=10485760
```

Optional MIME-type allow-list:

```text
ALLOWED_TYPES=application/pdf,image/png,image/jpeg,text/plain
```

The Lambda:

1. Receives the file name, MIME type, and claimed size.
2. Sanitizes the file name.
3. Rejects invalid requests.
4. Creates a unique S3 object key.
5. Generates a short-lived presigned `put_object` URL.
6. Returns the URL and object key to JavaScript.

Example key:

```text
uploads/<timestamp>-<random-id>-invoice.pdf
```

The project uses a URL expiry request of:

```text
300 seconds
```

---

## Direct Browser-to-S3 Upload

An important part of Project 2 is that the actual file does not pass through the Lambda function.

```text
Browser -> Lambda
```

sends only metadata and requests temporary upload authorization.

The actual file follows:

```text
Browser -> Amazon S3
```

using the presigned PUT URL.

This keeps the Lambda focused on authorization and validation rather than transferring the file contents.

---

## S3 Configuration

Keep the S3 bucket private and leave **Block Public Access enabled**.

For local browser uploads, configure S3 CORS. Example:

```json
[
    {
        "AllowedHeaders": [
            "*"
        ],
        "AllowedMethods": [
            "PUT"
        ],
        "AllowedOrigins": [
            "http://127.0.0.1:5500",
            "http://localhost:5500"
        ],
        "ExposeHeaders": [
            "ETag"
        ],
        "MaxAgeSeconds": 3000
    }
]
```

CORS controls whether the browser may make the cross-origin request. CORS does not replace IAM authorization.

---

## IAM Permissions

### Upload URL Lambda

The presigned URL is backed by the permissions of the signing identity. Restrict the role to the required upload prefix when possible.

Example:

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": "s3:PutObject",
            "Resource": "arn:aws:s3:::YOUR-BUCKET/uploads/*"
        }
    ]
}
```

### Notification Lambda

The notification Lambda requires permission to publish to the project's SNS topic:

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": "sns:Publish",
            "Resource": "YOUR-SNS-TOPIC-ARN"
        }
    ]
}
```

For a learning lab, roles may be reused if the required permissions are present. For production, separate least-privilege execution roles are preferable.

---

## Region Configuration

The presigned S3 request must be signed for the bucket's actual AWS Region.

For example, if the bucket is in:

```text
us-east-1
```

configure the Boto3 S3 client accordingly:

```python
s3 = boto3.client(
    "s3",
    region_name="us-east-1",
    config=Config(signature_version="s3v4")
)
```

A region mismatch can produce an error similar to:

```text
AuthorizationQueryParametersError
region 'ap-south-1' is wrong; expecting 'us-east-1'
```

Always verify the bucket region rather than assuming the Lambda Region and S3 Region are the same.

---

## Lambda Function URL

The browser calls the upload URL generator through a Lambda Function URL.

For the local student lab, the Function URL may be configured with:

```text
Auth type: NONE
```

and CORS allowing the local frontend origin.

For example:

```text
http://127.0.0.1:5500
```

The frontend then stores the endpoint in `script.js`:

```javascript
const LAMBDA_FUNCTION_URL =
    "https://YOUR-FUNCTION-URL.lambda-url.REGION.on.aws/";
```

> `Auth type: NONE` creates a publicly callable endpoint. A production deployment should add appropriate authentication, authorization, abuse prevention, monitoring, and rate limiting.

---

## SNS Notification Workflow

Create a Standard Amazon SNS topic, for example:

```text
cloudbinary-s3-upload-notifications
```

Create an email subscription and confirm it from the AWS confirmation email.

The notification Lambda can then use an environment variable:

```text
SNS_TOPIC_ARN=<your-topic-arn>
```

When a new object is created under the intended S3 prefix, the notification Lambda publishes file information to SNS.

Example email content:

```text
Cloud Binary - S3 Upload Notification

Event: ObjectCreated:Put
Bucket: <bucket-name>
File: uploads/<unique-file-name>
File Size: <size> bytes
Event Time: <timestamp>

Status: Upload Detected Successfully
```

---

## S3 Event Trigger

Connect the notification Lambda to the S3 bucket using:

```text
Event type:
All object create events
```

Recommended prefix:

```text
uploads/
```

This limits the notification workflow to objects created by the web-upload path.

---

## End-to-End Test

### Project 1

```text
1. Upload a test file to S3.
2. Confirm S3 invokes Lambda.
3. Confirm Lambda extracts the metadata.
4. Confirm Lambda publishes to SNS.
5. Confirm the notification email arrives.
6. Verify execution in CloudWatch Logs.
```

### Project 2

```text
1. Start VS Code Live Server.
2. Open the browser upload page.
3. Select or drag a supported file.
4. Click Upload files.
5. Verify the frontend receives a presigned URL.
6. Verify the browser PUT succeeds.
7. Verify the object appears under uploads/ in S3.
8. Verify S3 invokes the notification Lambda.
9. Verify SNS sends an email.
10. Verify both Lambda functions in CloudWatch Logs.
```

---

## Troubleshooting

### Invalid bucket name

Example:

```text
Invalid bucket name "my-bucket "
```

Check for leading or trailing spaces in `BUCKET_NAME`.

### Wrong S3 Region

Example:

```text
AuthorizationQueryParametersError
```

Verify the S3 client's signing Region matches the actual bucket Region.

### Content type not allowed

Example:

```text
Content type text/plain is not allowed
```

Add the MIME type to `ALLOWED_TYPES`, for example:

```text
application/pdf,image/png,image/jpeg,text/plain
```

### S3 upload failed with HTTP 403

Check:

- Presigned URL has not expired.
- Correct bucket Region is used when signing.
- `s3:PutObject` is allowed for the generated key.
- Upload `Content-Type` matches the signed `Content-Type`.
- Bucket policy does not explicitly deny the request.
- S3 CORS allows the exact frontend origin.

### CORS errors

Use browser developer tools:

```text
Chrome/Edge DevTools -> Network
```

Identify whether the failing request is:

```text
POST -> Lambda Function URL
```

or:

```text
PUT -> Amazon S3
```

This identifies whether the problem belongs to the API/Function URL side or the S3 upload side.

### Presigned URL opened directly in browser shows AccessDenied

A presigned URL generated for `put_object` authorizes an HTTP PUT. Opening the URL directly in the browser address bar normally sends a GET instead.

Use the application JavaScript or another HTTP PUT client for the actual upload.

---

## Security Notes

- Keep the S3 bucket private.
- Keep Block Public Access enabled unless a separate, validated requirement says otherwise.
- Do not expose AWS access keys in JavaScript.
- Use short-lived presigned URLs.
- Restrict IAM permissions to the required bucket, prefix, and SNS topic.
- Treat an unexpired presigned URL as temporary upload authorization and avoid sharing it.
- Sanitize client-provided file names.
- Validate file metadata before generating the URL.
- Use explicit content-type allow-lists when the business case permits.
- Use authentication and rate limiting for a production-facing upload API.
- Prefer separate least-privilege IAM roles for separate Lambda responsibilities.

### File Size Note

The example Lambda validates the size value submitted by the browser before generating the presigned URL. This is useful application validation, but the client-provided value is not an independent server-side guarantee of the number of bytes later uploaded through a presigned `put_object` URL.

For strict upload-size enforcement, design the production upload mechanism specifically for that requirement.

---

## Monitoring

Use Amazon CloudWatch Logs for both Lambda functions.

### Upload URL Lambda

Check for:

- Request parsing failures
- Invalid file metadata
- Presigned URL generation errors
- Configuration problems

### Notification Lambda

Check for:

- S3 event receipt
- Bucket and object key
- File size
- Event type
- SNS publish errors

---

## What These Projects Demonstrate

Together, the two projects provide practical experience with:

- AWS serverless architecture
- Event-driven systems
- Amazon S3
- S3 event notifications
- S3 presigned URLs
- AWS Lambda
- Lambda Function URLs
- Python and Boto3
- Amazon SNS
- IAM permissions
- CORS
- Environment variables
- CloudWatch Logs
- HTML
- CSS
- JavaScript
- Browser-to-cloud integration
- Debugging HTTP 400 and 403 errors
- Region and signature troubleshooting
- Least-privilege security concepts

---

## Project Progression

```text
PROJECT 1
========= 

S3
 |
 | ObjectCreated
 v
Lambda
 |
 v
SNS
 |
 v
Email


PROJECT 2
========= 

Web Browser
 |
 v
Upload URL Lambda
 |
 | Presigned URL
 v
Browser
 |
 | Direct PUT
 v
S3
 |
 | ObjectCreated
 v
Notification Lambda
 |
 v
SNS
 |
 v
Email
```

Project 1 teaches the event-driven backend.

Project 2 adds the customer-facing upload layer while reusing the notification concepts learned in Project 1.

---

## Interview-Ready Summary

> I completed two AWS serverless file-upload projects. In the first project, an Amazon S3 ObjectCreated event invokes a Python Lambda function that extracts file metadata and publishes an Amazon SNS email notification. In the second project, I extended the solution with an HTML, CSS, and JavaScript frontend. The frontend requests a short-lived S3 presigned PUT URL from a Python Lambda exposed through a Lambda Function URL, then uploads the actual file directly to the private S3 bucket. The S3 upload triggers the notification Lambda, which publishes the upload details through SNS. I configured IAM permissions, environment variables, S3 and Function URL CORS, CloudWatch logging, content-type validation, unique S3 object keys, and Region-correct S3 signing. I also troubleshot issues involving bucket-name formatting, MIME types, CORS, HTTP 403 responses, and presigned URL Region mismatches.

---

## Repository Documentation

Recommended documentation layout:

```text
README.md
project-1/
    lab.md
project-2/
    lab.md
    frontend/
        index.html
        style.css
        script.js
```

The individual `lab.md` guides should contain the detailed console steps and code. This README provides the high-level overview of both projects.

---

## Cleanup

After completing the labs, remove resources that are no longer required:

1. Delete test S3 objects.
2. Remove S3 triggers/event notifications.
3. Delete unused Lambda functions and Function URLs.
4. Delete SNS subscriptions and topics.
5. Remove lab-specific IAM policies and roles if they are no longer used.
6. Review CloudWatch log groups.
7. Empty and delete lab-only S3 buckets.
8. Stop VS Code Live Server.

---

## Status

- Project 1: S3 upload notification workflow completed.
- Project 2: Browser-based S3 upload using presigned URLs and SNS notification workflow completed.
