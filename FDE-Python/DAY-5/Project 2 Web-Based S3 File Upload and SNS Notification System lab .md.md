# Project 2 Lab: Web-Based S3 File Upload and SNS Notification System

## Business Scenario

Cloud Binary receives customer files through a web interface. Instead of giving users direct AWS credentials, the application generates a short-lived Amazon S3 presigned URL. The browser uploads the file directly to a private S3 bucket. An S3 `ObjectCreated` event then invokes a second AWS Lambda function, which extracts file metadata and publishes an Amazon SNS notification to the operations team.

This lab builds the complete solution from the frontend to the final email notification.

---

# 1. Final Architecture

```text
Customer
   |
   | Select / drag a file
   v
Local Web Application
index.html + style.css + script.js
   |
   | POST file metadata
   v
Lambda Function URL
   |
   v
Upload URL Generator Lambda
   |
   | Generate S3 presigned PUT URL
   v
Browser
   |
   | PUT actual file
   v
Amazon S3
cloudbinary-customer-files-wilson-2026
   |
   | ObjectCreated event
   v
Notification Lambda
   |
   | sns:Publish
   v
Amazon SNS
   |
   v
Operations Email
```

---

# 2. AWS Services and Tools Used

| Component | Purpose |
|---|---|
| HTML | Creates the upload page structure |
| CSS | Styles the upload page |
| JavaScript | Handles file selection, Lambda calls, and S3 uploads |
| VS Code Live Server | Serves the frontend locally |
| AWS Lambda Function URL | Provides an HTTPS endpoint for the frontend |
| AWS Lambda | Generates presigned URLs and processes S3 events |
| Amazon S3 | Stores uploaded files |
| AWS IAM | Controls Lambda permissions |
| Amazon SNS | Sends email notifications |
| Amazon CloudWatch Logs | Stores Lambda execution logs |

---

# 3. Important Region Configuration

The S3 bucket used in this lab is:

```text
cloudbinary-customer-files-wilson-2026
```

The bucket is in:

```text
us-east-1
```

The S3 client used to generate presigned URLs must therefore sign requests for `us-east-1`.

The project originally encountered this error when the URL was signed for the wrong region:

```text
AuthorizationQueryParametersError
region 'ap-south-1' is wrong; expecting 'us-east-1'
```

The corrected S3 client is:

```python
s3 = boto3.client(
    "s3",
    region_name="us-east-1",
    config=Config(signature_version="s3v4")
)
```

---

# PART A: BUILD THE FRONTEND

# Step 1: Create the Project Folder

Create a folder:

```text
aws-lambda-s3
```

Open the folder in Visual Studio Code.

Create three files:

```text
aws-lambda-s3/
|-- index.html
|-- style.css
`-- script.js
```

File responsibilities:

```text
index.html = page structure
style.css  = visual design
script.js  = application behavior and AWS calls
```

---

# Step 2: Create `index.html`

Paste the following into `index.html`:

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>S3 File Upload</title>
    <link rel="stylesheet" href="style.css">
</head>

<body>
    <main class="container">
        <h1>Upload files to S3</h1>

        <p class="description">
            Each upload goes straight to your bucket,
            triggers the destination Lambda,
            and sends an SNS alert.
        </p>

        <div id="dropArea" class="drop-area">
            <h2>Drop files here</h2>
            <p>
                or click to browse. Images get a preview.
                Max 10 MB per file.
            </p>

            <input
                type="file"
                id="fileInput"
                multiple
                hidden
            >
        </div>

        <div id="fileList" class="file-list">
            <p class="empty-message">
                No files selected yet.
            </p>
        </div>

        <div class="button-row">
            <button id="uploadButton" class="upload-button">
                Upload files
            </button>

            <button id="clearButton" class="clear-button">
                Clear list
            </button>
        </div>

        <div id="overallStatus" class="overall-status"></div>
    </main>

    <script src="script.js"></script>
</body>
</html>
```

---

# Step 3: Create `style.css`

Paste the following into `style.css`:

```css
* {
    box-sizing: border-box;
}

body {
    margin: 0;
    min-height: 100vh;
    background: #07131d;
    color: #f1f5f9;
    font-family: Arial, Helvetica, sans-serif;
}

.container {
    width: min(900px, 90%);
    margin: 90px auto;
}

h1 {
    margin-bottom: 15px;
    font-size: 46px;
}

.description {
    margin-bottom: 45px;
    color: #9fb6ca;
    font-size: 20px;
    line-height: 1.6;
}

.drop-area {
    min-height: 210px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    padding: 30px;
    border: 2px dashed #34495a;
    border-radius: 16px;
    background: #101e2a;
    text-align: center;
    cursor: pointer;
    transition: 0.2s ease;
}

.drop-area:hover,
.drop-area.dragging {
    border-color: #4db7dc;
    background: #132533;
}

.drop-area h2 {
    margin: 0 0 12px;
}

.drop-area p {
    margin: 0;
    color: #98adc1;
    font-size: 18px;
}

.file-list {
    margin-top: 35px;
}

.empty-message {
    color: #94a3b8;
    text-align: center;
}

.file-card {
    display: flex;
    align-items: center;
    gap: 18px;
    margin-bottom: 15px;
    padding: 18px;
    border: 1px solid #304557;
    border-radius: 14px;
    background: #10202c;
}

.file-icon {
    width: 75px;
    height: 75px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    border-radius: 12px;
    background: #071520;
    color: #9bb7cf;
    font-weight: bold;
}

.file-info {
    flex: 1;
    min-width: 0;
}

.file-name {
    margin-bottom: 7px;
    font-size: 18px;
    word-break: break-word;
}

.file-size {
    color: #8da3b7;
    font-size: 14px;
}

.file-status {
    margin-top: 7px;
    color: #9fb6ca;
    font-size: 14px;
}

.success {
    color: #52d69a;
}

.error {
    color: #ff6969;
}

.remove-button {
    border: none;
    background: transparent;
    color: #9db3c7;
    font-size: 25px;
    cursor: pointer;
}

.progress-track {
    height: 7px;
    margin-top: 12px;
    overflow: hidden;
    border-radius: 20px;
    background: #263949;
}

.progress-bar {
    width: 0%;
    height: 100%;
    background: #4db7dc;
    transition: width 0.2s ease;
}

.button-row {
    display: flex;
    gap: 14px;
    margin-top: 30px;
}

button {
    padding: 16px 29px;
    border-radius: 11px;
    font-size: 18px;
    cursor: pointer;
}

.upload-button {
    border: none;
    background: #4db7dc;
    color: #07131d;
}

.upload-button:hover {
    background: #70c9e7;
}

.clear-button {
    border: 1px solid #354b5e;
    background: transparent;
    color: #f1f5f9;
}

button:disabled {
    cursor: not-allowed;
    opacity: 0.45;
}

.overall-status {
    margin-top: 25px;
    color: #9fb6ca;
    font-size: 17px;
}

@media (max-width: 600px) {
    .container {
        margin: 40px auto;
    }

    h1 {
        font-size: 34px;
    }

    .button-row {
        flex-direction: column;
    }

    button {
        width: 100%;
    }
}
```

---

# Step 4: Create `script.js`

`script.js` performs the following workflow:

```text
Select file
    -> validate size
    -> POST metadata to Lambda
    -> receive presigned uploadUrl
    -> PUT file to S3
    -> display status
```

Paste:

```javascript
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Replace this with your real Lambda Function URL.
const LAMBDA_FUNCTION_URL =
    "PASTE_LAMBDA_FUNCTION_URL_HERE";

const dropArea = document.getElementById("dropArea");
const fileInput = document.getElementById("fileInput");
const fileList = document.getElementById("fileList");
const uploadButton = document.getElementById("uploadButton");
const clearButton = document.getElementById("clearButton");
const overallStatus = document.getElementById("overallStatus");

let selectedFiles = [];

dropArea.addEventListener("click", () => {
    fileInput.click();
});

fileInput.addEventListener("change", event => {
    addFiles(Array.from(event.target.files));
    fileInput.value = "";
});

dropArea.addEventListener("dragover", event => {
    event.preventDefault();
    dropArea.classList.add("dragging");
});

dropArea.addEventListener("dragleave", () => {
    dropArea.classList.remove("dragging");
});

dropArea.addEventListener("drop", event => {
    event.preventDefault();
    dropArea.classList.remove("dragging");
    addFiles(Array.from(event.dataTransfer.files));
});

function addFiles(files) {
    for (const file of files) {
        selectedFiles.push({
            id: crypto.randomUUID(),
            file,
            status: "Ready",
            progress: 0
        });
    }

    renderFiles();
}

function removeFile(id) {
    selectedFiles = selectedFiles.filter(item => item.id !== id);
    renderFiles();
}

function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function renderFiles() {
    fileList.innerHTML = "";

    if (selectedFiles.length === 0) {
        fileList.innerHTML = `
            <p class="empty-message">
                No files selected yet.
            </p>
        `;
        return;
    }

    for (const item of selectedFiles) {
        const card = document.createElement("div");
        card.className = "file-card";

        const extension = item.file.name
            .split(".")
            .pop()
            .toUpperCase()
            .slice(0, 4);

        const statusClass =
            item.status === "Uploaded"
                ? "success"
                : item.status.startsWith("Error")
                ? "error"
                : "";

        card.innerHTML = `
            <div class="file-icon">${extension}</div>

            <div class="file-info">
                <div class="file-name">
                    ${escapeHtml(item.file.name)}
                </div>

                <div class="file-size">
                    ${formatBytes(item.file.size)}
                </div>

                <div class="file-status ${statusClass}">
                    ${escapeHtml(item.status)}
                </div>

                <div class="progress-track">
                    <div
                        class="progress-bar"
                        style="width:${item.progress}%"
                    ></div>
                </div>
            </div>

            <button
                class="remove-button"
                data-id="${item.id}"
                type="button"
            >
                &times;
            </button>
        `;

        card.querySelector(".remove-button")
            .addEventListener("click", () => removeFile(item.id));

        fileList.appendChild(card);
    }
}

async function getUploadUrl(file) {
    const contentType = file.type || "application/octet-stream";

    const response = await fetch(
        LAMBDA_FUNCTION_URL,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                fileName: file.name,
                contentType,
                size: file.size
            })
        }
    );

    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data.error ||
            `Could not get upload URL (HTTP ${response.status})`
        );
    }

    return data;
}

async function uploadToS3(file, uploadUrl) {
    const contentType = file.type || "application/octet-stream";

    const response = await fetch(
        uploadUrl,
        {
            method: "PUT",
            headers: {
                "Content-Type": contentType
            },
            body: file
        }
    );

    if (!response.ok) {
        throw new Error(
            `S3 upload failed (HTTP ${response.status})`
        );
    }
}

async function uploadFile(item) {
    if (item.file.size <= 0 || item.file.size > MAX_FILE_SIZE) {
        throw new Error(
            "File must be between 1 byte and 10 MB"
        );
    }

    item.status = "Getting secure upload URL...";
    item.progress = 20;
    renderFiles();

    const result = await getUploadUrl(item.file);

    item.status = "Uploading to S3...";
    item.progress = 60;
    renderFiles();

    await uploadToS3(item.file, result.uploadUrl);

    item.status = "Uploaded";
    item.progress = 100;
    item.key = result.key;
    renderFiles();
}

uploadButton.addEventListener("click", async () => {
    if (selectedFiles.length === 0) {
        overallStatus.textContent = "Select at least one file.";
        return;
    }

    uploadButton.disabled = true;
    clearButton.disabled = true;
    overallStatus.textContent = "Uploading...";

    let uploaded = 0;
    let failed = 0;

    for (const item of selectedFiles) {
        try {
            await uploadFile(item);
            uploaded++;
        } catch (error) {
            console.error(error);
            item.status = `Error: ${error.message}`;
            item.progress = 0;
            failed++;
            renderFiles();
        }
    }

    overallStatus.textContent =
        `${uploaded} uploaded, ${failed} failed.`;

    uploadButton.disabled = false;
    clearButton.disabled = false;
});

clearButton.addEventListener("click", () => {
    selectedFiles = [];
    overallStatus.textContent = "";
    renderFiles();
});

renderFiles();
```

Do not replace `PASTE_LAMBDA_FUNCTION_URL_HERE` until the Function URL has been created.

---

# Step 5: Run the Frontend Locally

Install the **Live Server** extension in VS Code.

Open `index.html`, right-click, and choose:

```text
Open with Live Server
```

The application may open at:

```text
http://127.0.0.1:5500/aws-lambda-s3/index.html
```

The browser origin used by CORS is:

```text
http://127.0.0.1:5500
```

The `/aws-lambda-s3/index.html` part is a path and is not part of the origin.

---

# PART B: CONFIGURE AMAZON S3

# Step 6: Create or Select the S3 Bucket

This lab uses:

```text
cloudbinary-customer-files-wilson-2026
```

Region:

```text
us-east-1
```

Keep **Block Public Access enabled**.

The S3 bucket does not need to be made public. The browser receives temporary upload authorization through the presigned URL.

---

# Step 7: Configure S3 CORS

Go to:

```text
S3
-> cloudbinary-customer-files-wilson-2026
-> Permissions
-> Cross-origin resource sharing (CORS)
-> Edit
```

Paste exactly:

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

Important:

- Do not include HTML `<a href>` tags.
- Do not add a trailing comma after the final origin.
- In the S3 console CORS editor, use the JSON array directly. Do not wrap it in `{ "CORSRules": ... }`.

---

# PART C: CREATE THE PRESIGNED URL LAMBDA

# Step 8: Create the Upload URL Generator Lambda

Create a Lambda function named:

```text
cloudbinary-upload-url-generator
```

Runtime:

```text
Python
```

Architecture:

```text
x86_64
```

Allow Lambda to create a basic execution role or choose an appropriate existing lab role.

---

# Step 9: Configure Environment Variables

Go to:

```text
Lambda
-> cloudbinary-upload-url-generator
-> Configuration
-> Environment variables
```

Configure:

```text
BUCKET_NAME = cloudbinary-customer-files-wilson-2026
UPLOAD_PREFIX = uploads/
MAX_BYTES = 10485760
```

Optional allow-list:

```text
ALLOWED_TYPES = application/pdf,image/png,image/jpeg,text/plain
```

If `ALLOWED_TYPES` is omitted, the supplied code accepts any content type that passes the other validation checks.

The lab previously returned:

```text
Content type text/plain is not allowed
```

when a `.txt` file was selected but `text/plain` was missing from `ALLOWED_TYPES`.

---

# Step 10: Configure S3 IAM Permission

The Lambda identity that signs the presigned PUT must have appropriate `s3:PutObject` permission for the target objects.

A least-privilege statement for this lab is:

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": "s3:PutObject",
            "Resource": "arn:aws:s3:::cloudbinary-customer-files-wilson-2026/uploads/*"
        }
    ]
}
```

Example policy name:

```text
AllowPresignedUploadsToS3
```

The Lambda does not require `AmazonS3FullAccess` for this operation.

---

# Step 11: Add the Upload URL Generator Python Code

Replace the Lambda's default code with:

```python
import base64
import json
import os
import re
import time
import uuid

import boto3
from botocore.config import Config


BUCKET = os.environ["BUCKET_NAME"]
PREFIX = os.environ.get("UPLOAD_PREFIX", "uploads/")
MAX_BYTES = int(os.environ.get("MAX_BYTES", 10 * 1024 * 1024))
URL_EXPIRY_SECONDS = 300

ALLOWED_TYPES = [
    content_type.strip()
    for content_type in os.environ.get(
        "ALLOWED_TYPES",
        ""
    ).split(",")
    if content_type.strip()
]

# The S3 bucket for this lab is in us-east-1.
s3 = boto3.client(
    "s3",
    region_name="us-east-1",
    config=Config(signature_version="s3v4")
)


def _response(status, body):
    return {
        "statusCode": status,
        "headers": {
            "Content-Type": "application/json"
        },
        "body": json.dumps(body)
    }


def _safe_name(name):
    name = os.path.basename(name)
    name = re.sub(r"[^A-Za-z0-9._-]", "_", name)
    return name[:100] or "file"


def lambda_handler(event, context):
    try:
        raw = event.get("body") or "{}"

        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw).decode("utf-8")

        data = json.loads(raw)

        file_name = _safe_name(data["fileName"])
        content_type = (
            data.get("contentType")
            or "application/octet-stream"
        )
        size = int(data.get("size", 0))

    except (
        KeyError,
        ValueError,
        TypeError,
        json.JSONDecodeError
    ):
        return _response(
            400,
            {"error": "Invalid request body"}
        )

    if size <= 0 or size > MAX_BYTES:
        return _response(
            400,
            {
                "error":
                f"File must be between 1 byte and {MAX_BYTES} bytes"
            }
        )

    if ALLOWED_TYPES and content_type not in ALLOWED_TYPES:
        return _response(
            400,
            {
                "error":
                f"Content type {content_type} is not allowed"
            }
        )

    key = (
        f"{PREFIX}"
        f"{int(time.time())}-"
        f"{uuid.uuid4().hex[:8]}-"
        f"{file_name}"
    )

    try:
        upload_url = s3.generate_presigned_url(
            ClientMethod="put_object",
            Params={
                "Bucket": BUCKET,
                "Key": key,
                "ContentType": content_type
            },
            ExpiresIn=URL_EXPIRY_SECONDS
        )

    except Exception as error:
        print(
            "Error generating presigned URL:",
            str(error)
        )

        return _response(
            500,
            {"error": "Unable to generate upload URL"}
        )

    return _response(
        200,
        {
            "uploadUrl": upload_url,
            "key": key
        }
    )
```

Click **Deploy**.

---

# Step 12: Test the Upload URL Lambda

Create a Lambda test event:

```text
TestfileUpload
```

Use:

```json
{
  "body": "{\"fileName\":\"invoice.pdf\",\"contentType\":\"application/pdf\",\"size\":24576}",
  "isBase64Encoded": false
}
```

Expected result:

```text
Status: Succeeded
statusCode: 200
```

The response body should include:

```text
uploadUrl
key
```

The key should resemble:

```text
uploads/<timestamp>-<random-id>-invoice.pdf
```

## Troubleshooting: Invalid Bucket Name

The lab encountered:

```text
Invalid bucket name "cloudbinary-customer-files-wilson-2026 "
```

The cause was a trailing space in the `BUCKET_NAME` environment variable.

Correct value:

```text
cloudbinary-customer-files-wilson-2026
```

## Troubleshooting: Wrong Region

If S3 returns:

```text
AuthorizationQueryParametersError
region 'ap-south-1' is wrong; expecting 'us-east-1'
```

ensure the S3 client contains:

```python
region_name="us-east-1"
```

Generate a new presigned URL after fixing the region. Existing signatures cannot be repaired.

---

# Step 13: Create the Lambda Function URL

Open:

```text
Lambda
-> cloudbinary-upload-url-generator
-> Configuration
-> Function URL
```

Create a Function URL.

For this local learning lab:

```text
Auth type: NONE
```

Configure Function URL CORS for the local frontend. The exact console fields can vary, but the intended settings are:

```text
Allowed origin:
http://127.0.0.1:5500
```

If also using localhost, allow:

```text
http://localhost:5500
```

Allow:

```text
POST
```

and the request header:

```text
content-type
```

> `Auth type: NONE` makes this endpoint publicly callable. This is acceptable for a controlled student lab, but a production customer upload service should add appropriate authentication, authorization, abuse controls, monitoring, and rate limiting.

---

# Step 14: Connect the Frontend to Lambda

Copy the Lambda Function URL.

In `script.js`, replace:

```javascript
const LAMBDA_FUNCTION_URL =
    "PASTE_LAMBDA_FUNCTION_URL_HERE";
```

with the actual Function URL:

```javascript
const LAMBDA_FUNCTION_URL =
    "https://YOUR-FUNCTION-URL.lambda-url.REGION.on.aws/";
```

Do not commit a sensitive application configuration if future versions introduce credentials. A Function URL is an endpoint, not an AWS secret key, but an unauthenticated lab endpoint should still be treated carefully to avoid unwanted use.

Save `script.js` and refresh the local page.

---

# Step 15: Upload a File from the Web Page

Open:

```text
http://127.0.0.1:5500/aws-lambda-s3/index.html
```

Select a file such as:

```text
DEGREE.pdf
```

The lab successfully tested a PDF around:

```text
236.4 KB
```

Click:

```text
Upload files
```

Expected application stages:

```text
Ready
-> Getting secure upload URL...
-> Uploading to S3...
-> Uploaded
```

Then verify in S3:

```text
cloudbinary-customer-files-wilson-2026
    |
    `-- uploads/
```

The successful implementation created the `uploads/` prefix in the bucket and stored browser-uploaded objects there.

---

# PART D: CREATE THE SNS NOTIFICATION SYSTEM

# Step 16: Create the SNS Topic

In Amazon SNS, create a **Standard** topic:

```text
cloudbinary-s3-upload-notifications
```

For this architecture, keeping S3, the notification Lambda, and SNS in `us-east-1` simplifies the event-driven integration.

Copy the Topic ARN.

Example format:

```text
arn:aws:sns:us-east-1:<account-id>:cloudbinary-s3-upload-notifications
```

---

# Step 17: Create and Confirm the Email Subscription

Inside the SNS topic, create a subscription:

```text
Protocol: Email
Endpoint: <your-email-address>
```

AWS initially shows:

```text
Pending confirmation
```

Open the AWS notification email and select:

```text
Confirm subscription
```

Return to SNS and verify:

```text
Confirmed
```

---

# Step 18: Create the Notification Lambda

Create another Lambda function:

```text
cloudbinary-s3-upload-processor
```

Recommended region:

```text
us-east-1
```

Runtime:

```text
Python
```

Architecture:

```text
x86_64
```

Configure environment variable:

```text
SNS_TOPIC_ARN = <actual SNS topic ARN>
```

---

# Step 19: Configure SNS Permission

The notification Lambda identity needs:

```text
sns:Publish
```

A least-privilege statement is:

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": "sns:Publish",
            "Resource": "arn:aws:sns:us-east-1:<account-id>:cloudbinary-s3-upload-notifications"
        }
    ]
}
```

## Note About the Lab IAM Role

During the hands-on lab, the existing Lambda execution role was reused and the SNS email notification succeeded.

That is acceptable for demonstrating the workflow. For production, separate least-privilege roles are recommended:

```text
Upload URL Lambda Role
    -> CloudWatch logging
    -> s3:PutObject on bucket/uploads/*

Notification Lambda Role
    -> CloudWatch logging
    -> sns:Publish on the notification topic
```

This prevents each Lambda from receiving permissions it does not require.

---

# Step 20: Add the Notification Lambda Python Code

Use:

```python
import json
import os
import urllib.parse
import boto3


sns = boto3.client("sns")

SNS_TOPIC_ARN = os.environ["SNS_TOPIC_ARN"]


# Function 1: Extract S3 object information
def extract_file_details(record):
    bucket_name = record["s3"]["bucket"]["name"]

    object_key = urllib.parse.unquote_plus(
        record["s3"]["object"]["key"]
    )

    file_size = record["s3"]["object"].get("size", 0)
    event_name = record["eventName"]
    event_time = record.get("eventTime", "Unknown")

    return {
        "bucket": bucket_name,
        "file_name": object_key,
        "file_size": file_size,
        "event": event_name,
        "event_time": event_time
    }


# Function 2: Generate notification message
def generate_notification(details):
    message = f"""
Cloud Binary - S3 Upload Notification

Event: {details['event']}
Bucket: {details['bucket']}
File: {details['file_name']}
File Size: {details['file_size']} bytes
Event Time: {details['event_time']}

Status: Upload Detected Successfully
"""

    return message


# Function 3: Send notification using SNS
def send_notification(message):
    response = sns.publish(
        TopicArn=SNS_TOPIC_ARN,
        Subject="New S3 Object Uploaded",
        Message=message
    )

    return response["MessageId"]


# Main Lambda handler
def lambda_handler(event, context):
    print("Received S3 Event")

    results = []

    for record in event["Records"]:
        details = extract_file_details(record)

        print(
            "File Details:",
            json.dumps(details)
        )

        message = generate_notification(details)
        message_id = send_notification(message)

        results.append({
            "file": details["file_name"],
            "message_id": message_id,
            "status": "Notification Sent"
        })

    return {
        "statusCode": 200,
        "body": json.dumps(results)
    }
```

Click **Deploy**.

---

# Step 21: Configure the S3 ObjectCreated Trigger

Open:

```text
Lambda
-> cloudbinary-s3-upload-processor
-> Add trigger
```

Choose:

```text
S3
```

Select:

```text
cloudbinary-customer-files-wilson-2026
```

Event type:

```text
All object create events
```

Recommended prefix for this project:

```text
uploads/
```

Using the prefix ensures that only objects uploaded through the application's `uploads/` path invoke this notification workflow.

Acknowledge the recursive invocation warning if AWS displays it and add the trigger.

The notification Lambda in this lab does not write files back to the same S3 prefix, so the architecture does not intentionally create a recursion loop.

---

# PART E: END-TO-END TEST

# Step 22: Upload Through the Website

Open:

```text
http://127.0.0.1:5500/aws-lambda-s3/index.html
```

Select a supported test file.

Examples:

```text
invoice.pdf
DEGREE.pdf
sample.txt
sample.png
```

If using `ALLOWED_TYPES`, make sure the file's browser-reported MIME type is included.

Click:

```text
Upload files
```

Expected frontend result:

```text
Uploaded
```

and an overall status similar to:

```text
1 uploaded, 0 failed.
```

---

# Step 23: Verify the S3 Object

Open:

```text
S3
-> cloudbinary-customer-files-wilson-2026
-> uploads/
```

Look for an object resembling:

```text
<timestamp>-<random-id>-DEGREE.pdf
```

The unique key format reduces accidental overwrites where multiple customers upload files with the same original name.

---

# Step 24: Verify the SNS Email

After the S3 object is created:

```text
S3 ObjectCreated
    -> notification Lambda
    -> SNS
    -> email
```

The notification should contain information similar to:

```text
Cloud Binary - S3 Upload Notification

Event: ObjectCreated:Put
Bucket: cloudbinary-customer-files-wilson-2026
File: uploads/<unique-name>-DEGREE.pdf
File Size: <actual-size> bytes
Event Time: <S3 event timestamp>

Status: Upload Detected Successfully
```

The exact event name can vary depending on how S3 creates the object.

---

# Step 25: Verify CloudWatch Logs

Open:

```text
Lambda
-> cloudbinary-s3-upload-processor
-> Monitor
-> View CloudWatch logs
```

Open the latest log stream.

Look for:

```text
Received S3 Event
```

and:

```text
File Details:
```

Verify:

- Correct bucket name
- Correct `uploads/...` object key
- File size
- ObjectCreated event
- No `AccessDenied` or unhandled errors

CloudWatch Logs are the first place to inspect if the email notification stops working.

---

# 26. Complete Request Flow Explained

## Phase 1: Request Upload Authorization

The browser sends only file metadata to the upload Lambda:

```json
{
    "fileName": "DEGREE.pdf",
    "contentType": "application/pdf",
    "size": 242000
}
```

The Lambda validates the request and generates a temporary URL.

The actual file is not sent through Lambda.

## Phase 2: Direct S3 Upload

The Lambda returns:

```json
{
    "uploadUrl": "https://...",
    "key": "uploads/...-DEGREE.pdf"
}
```

JavaScript extracts:

```javascript
result.uploadUrl
```

and performs:

```javascript
fetch(result.uploadUrl, {
    method: "PUT",
    headers: {
        "Content-Type": file.type
    },
    body: file
});
```

The file therefore travels:

```text
Browser -> Amazon S3
```

rather than:

```text
Browser -> Lambda -> Amazon S3
```

## Phase 3: Event-Driven Notification

After S3 creates the object:

```text
S3
-> ObjectCreated event
-> notification Lambda
-> SNS
-> email
```

This is an event-driven serverless architecture.

---

# 27. Security Concepts Demonstrated

## Private S3 Bucket

Keep S3 Block Public Access enabled. Presigned URLs provide temporary authorization without converting the bucket into a public upload location.

## Short-Lived URLs

This project uses:

```python
URL_EXPIRY_SECONDS = 300
```

which requests a 5-minute presigned URL validity period.

## Restricted S3 Prefix

The upload Lambda permission is restricted to:

```text
bucket/uploads/*
```

rather than the entire AWS account or every S3 bucket.

## Safe Object Names

The Lambda cleans client-supplied file names:

```python
name = os.path.basename(name)
name = re.sub(r"[^A-Za-z0-9._-]", "_", name)
```

A timestamp and random UUID fragment are also added to the key.

## File Size Validation

The application accepts a claimed file size up to:

```text
10 MiB
10,485,760 bytes
```

Important: this application-side check validates the size value supplied when requesting the presigned URL. A presigned `put_object` URL does not, by itself, turn that client-supplied metadata value into a strict independently enforced upload-size condition. Production systems that require strict server-side upload-size enforcement should use an architecture designed for that requirement.

## Content-Type Allow List

Example:

```text
application/pdf
image/png
image/jpeg
text/plain
```

The browser must use the same `Content-Type` when performing the PUT because `ContentType` is part of the parameters used to generate the signed request.

---

# 28. Troubleshooting Guide

## Error: Invalid bucket name

Example:

```text
Invalid bucket name "cloudbinary-customer-files-wilson-2026 "
```

Cause:

```text
Trailing space in BUCKET_NAME
```

Fix:

```text
BUCKET_NAME=cloudbinary-customer-files-wilson-2026
```

---

## Error: Wrong region

Example:

```text
AuthorizationQueryParametersError
region 'ap-south-1' is wrong; expecting 'us-east-1'
```

Fix:

```python
s3 = boto3.client(
    "s3",
    region_name="us-east-1",
    config=Config(signature_version="s3v4")
)
```

Then generate a fresh URL.

---

## Error: S3 CORS configuration does not validate

Incorrect configurations included HTML link markup or invalid JSON.

Use:

```json
[
    {
        "AllowedHeaders": ["*"],
        "AllowedMethods": ["PUT"],
        "AllowedOrigins": [
            "http://127.0.0.1:5500",
            "http://localhost:5500"
        ],
        "ExposeHeaders": ["ETag"],
        "MaxAgeSeconds": 3000
    }
]
```

---

## Error: Content type is not allowed

Example:

```text
Content type text/plain is not allowed
```

Either add:

```text
text/plain
```

to `ALLOWED_TYPES`, or omit `ALLOWED_TYPES` for an unrestricted lab test.

---

## Error: S3 upload failed HTTP 403

Check:

1. The presigned URL is fresh.
2. The signing region is `us-east-1` for this bucket.
3. Lambda's execution identity has `s3:PutObject` for:

```text
arn:aws:s3:::cloudbinary-customer-files-wilson-2026/uploads/*
```

4. The upload request uses the same content type used while signing.
5. The bucket policy does not contain an explicit deny that applies to the request.
6. S3 CORS allows the exact frontend origin.

Use Chrome DevTools:

```text
Option + Command + I
-> Network
```

Look for:

```text
POST -> Lambda Function URL
PUT  -> S3 presigned URL
```

A failed POST points toward Lambda/Function URL configuration.

A failed S3 PUT points toward the signature, IAM/bucket policy, content-type, region, or S3 configuration.

Never post an unexpired presigned URL into tickets, chats, screenshots, or documentation. Treat it as temporary authorization.

---

## Error: Opening the presigned URL shows XML AccessDenied

A URL generated for:

```text
put_object
```

is intended for an HTTP `PUT`.

Opening it in a browser address bar normally makes a `GET`, which is not the operation that was signed.

Use the JavaScript uploader or an HTTP PUT client instead.

---

# 29. Final Validation Checklist

## Frontend

- [ ] `index.html` works
- [ ] `style.css` loads
- [ ] `script.js` loads
- [ ] Live Server runs at `127.0.0.1:5500`
- [ ] File browser works
- [ ] Drag and drop works
- [ ] Upload status is displayed

## S3

- [ ] Bucket exists in `us-east-1`
- [ ] Block Public Access remains enabled
- [ ] S3 CORS is configured
- [ ] `uploads/` prefix receives files

## Upload URL Lambda

- [ ] `BUCKET_NAME` is correct
- [ ] `UPLOAD_PREFIX=uploads/`
- [ ] `MAX_BYTES=10485760`
- [ ] Correct S3 region is used
- [ ] `s3:PutObject` permission exists
- [ ] Presigned URL generation succeeds
- [ ] Function URL works
- [ ] Function URL CORS allows the frontend origin

## Notification System

- [ ] SNS topic exists
- [ ] Email subscription is confirmed
- [ ] Notification Lambda exists
- [ ] `SNS_TOPIC_ARN` is configured
- [ ] `sns:Publish` permission exists
- [ ] S3 ObjectCreated trigger is configured
- [ ] Email notification is received
- [ ] CloudWatch logs show successful processing

---

# 30. Successful Final Result

The completed project demonstrates this full workflow:

```text
User selects file
      |
      v
Local Web App
      |
      | POST metadata
      v
Upload URL Lambda
      |
      | generate presigned URL
      v
Browser
      |
      | PUT file
      v
Private Amazon S3 bucket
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
Email notification
```

The hands-on implementation successfully reached the major end-to-end milestones:

- Local browser uploader running on `127.0.0.1:5500`
- Presigned URL generation
- Direct browser-to-S3 upload
- Files appearing under `uploads/`
- S3 event processing
- SNS email notification

---

# 31. Interview-Ready Explanation

> I built an event-driven serverless file-upload application on AWS. I created an HTML, CSS, and JavaScript frontend that runs locally and lets users select or drag files for upload. The frontend sends only the file metadata to an AWS Lambda Function URL. A Python Lambda validates the request and generates a short-lived S3 presigned PUT URL. The browser then uploads the file directly to a private Amazon S3 bucket without exposing AWS credentials. Files are stored under an `uploads/` prefix with unique object keys. An S3 ObjectCreated event invokes a second Python Lambda, which extracts the object metadata and publishes a notification to Amazon SNS. SNS then sends an email notification to the subscribed operations address. I used IAM permissions, S3 and Function URL CORS configuration, environment variables, and CloudWatch Logs to secure and troubleshoot the workflow.

---

# 32. Key Learning Points

After completing the project, a student should be able to explain:

1. What an S3 presigned URL is.
2. Why the actual file uploads directly from the browser to S3.
3. Why a private bucket can still accept a correctly signed temporary upload request.
4. Why CORS is required when the frontend and AWS resources have different origins.
5. The difference between S3 CORS and IAM authorization.
6. Why the S3 signing region must match the bucket region.
7. Why signed request headers such as `Content-Type` must remain consistent.
8. How S3 `ObjectCreated` events invoke Lambda.
9. How Lambda publishes to Amazon SNS.
10. How CloudWatch Logs help troubleshoot serverless applications.
11. Why least-privilege IAM roles are preferable to broad shared roles in production.

---

# 33. Cleanup

When the lab is no longer required:

1. Delete test files under `uploads/`.
2. Remove the S3 event notification/trigger.
3. Delete the notification Lambda if it is no longer needed.
4. Delete the upload URL generator Lambda if it is no longer needed.
5. Remove Lambda Function URL resources/configuration that are no longer needed.
6. Delete the SNS email subscription.
7. Delete the SNS topic.
8. Empty and delete the S3 bucket if the bucket is lab-only.
9. Remove lab-specific IAM inline policies or roles if nothing else uses them.
10. Review CloudWatch log groups and remove lab-specific logs if appropriate.
11. Stop Live Server. Local `index.html`, `style.css`, and `script.js` can be kept as project source files.

---

# Lab Complete

You have completed the **Web-Based S3 File Upload and SNS Notification System** project.

The solution combines frontend development with AWS serverless services and demonstrates presigned URLs, private S3 uploads, CORS, IAM, Lambda Function URLs, event-driven Lambda processing, SNS email notifications, and CloudWatch troubleshooting in one end-to-end project.
