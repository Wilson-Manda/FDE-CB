# Lab: S3 Object Upload Notification System

## Project Scenario

Cloud Binary receives hundreds of customer files every day. In this lab, you will build an event-driven AWS solution that automatically detects when a file is uploaded to Amazon S3, extracts the file metadata with an AWS Lambda Python function, and sends an email notification through Amazon SNS.

## Learning Objectives

By the end of this lab, you will be able to:

- Create an Amazon S3 bucket for customer uploads.
- Create an Amazon SNS topic and email subscription.
- Create an AWS Lambda function using Python.
- Configure IAM permissions so Lambda can publish to SNS.
- Configure an S3 ObjectCreated event to invoke Lambda.
- Extract the bucket name, object key, file size, and event time from an S3 event.
- Test the complete workflow with a sample upload.
- Troubleshoot the application using Amazon CloudWatch Logs.

---

## Architecture

```text
Customer
   |
   | Upload invoice.pdf
   v
Amazon S3
   |
   | ObjectCreated event
   v
AWS Lambda
   |
   | Python extracts metadata
   v
Amazon SNS
   |
   | Email notification
   v
Operations Team
```

## AWS Services Used

| Service | Purpose |
|---|---|
| Amazon S3 | Stores uploaded customer files |
| AWS Lambda | Processes S3 upload events |
| Python | Extracts and formats object metadata |
| Amazon SNS | Sends email notifications |
| AWS IAM | Controls Lambda permissions |
| Amazon CloudWatch Logs | Stores Lambda execution logs |

---

# Step 1: Create an SNS Topic

1. Sign in to the AWS Management Console.
2. Search for **SNS**.
3. Open **Amazon Simple Notification Service**.
4. Select **Topics**.
5. Select **Create topic**.
6. Choose **Standard**.
7. Enter the topic name:

```text
cloudbinary-s3-upload-notifications
```

8. Select **Create topic**.
9. Copy the **Topic ARN**. It will look similar to:

```text
arn:aws:sns:<region>:<account-id>:cloudbinary-s3-upload-notifications
```

> Keep the Topic ARN. You will use it in the Lambda configuration later.

### Checkpoint

- [ ] SNS topic created
- [ ] Topic ARN copied

---

# Step 2: Create an Email Subscription

1. Open the SNS topic you created.
2. Select **Create subscription**.
3. For **Protocol**, choose:

```text
Email
```

4. For **Endpoint**, enter an email address you can access.
5. Select **Create subscription**.

The subscription initially shows:

```text
Pending confirmation
```

### Confirm the subscription

1. Open the email inbox.
2. Find the AWS Notifications confirmation email.
3. Select **Confirm subscription**.
4. Return to the SNS console.
5. Verify that the subscription status is **Confirmed**.

### Checkpoint

- [ ] Email subscription created
- [ ] Email subscription confirmed

---

# Step 3: Create an S3 Bucket

1. In the AWS Console, open **Amazon S3**.
2. Select **Create bucket**.
3. Enter a globally unique bucket name, for example:

```text
cloudbinary-customer-files-<your-name>-<unique-number>
```

Example only:

```text
cloudbinary-customer-files-wilson-1201
```

> S3 bucket names must be globally unique. If the name already exists, choose another unique name.

4. Select the AWS Region you are using for the lab.
5. For this lab, keep **Block all public access** enabled.
6. Keep the remaining settings at their defaults unless your AWS environment requires different settings.
7. Select **Create bucket**.

> Do not upload the test file yet. We will first create Lambda and connect the services.

### Checkpoint

- [ ] S3 bucket created
- [ ] Bucket name recorded

---

# Step 4: Create the Lambda Function

1. Open **AWS Lambda**.
2. Select **Create function**.
3. Choose **Author from scratch**.
4. Function name:

```text
cloudbinary-s3-upload-processor
```

5. Runtime: choose a currently supported **Python** runtime available in your AWS Lambda console.
6. Architecture:

```text
x86_64
```

7. Under permissions, allow AWS Lambda to create a basic execution role.
8. Select **Create function**.

### Checkpoint

- [ ] Lambda function created
- [ ] Python runtime selected
- [ ] Lambda execution role created

---

# Step 5: Give Lambda Permission to Publish to SNS

The Lambda function requires IAM permission to call `sns:Publish`.

1. Open the Lambda function.
2. Select **Configuration**.
3. Select **Permissions**.
4. Under **Execution role**, select the role name.
5. The IAM console opens.
6. Add permission that allows the Lambda execution role to perform:

```text
sns:Publish
```

For a learning lab, an AWS-managed SNS policy can be used if permitted by your environment. For a production design, use least privilege and allow `sns:Publish` only to this project's SNS topic ARN.

A least-privilege statement would conceptually resemble:

```json
{
  "Effect": "Allow",
  "Action": "sns:Publish",
  "Resource": "arn:aws:sns:<region>:<account-id>:cloudbinary-s3-upload-notifications"
}
```

### Checkpoint

- [ ] Lambda execution role can publish to SNS

---

# Step 6: Add the Python Code

1. Return to the Lambda function.
2. Open the **Code** section.
3. Replace the sample Lambda code with the following:

```python
import json
import boto3
import urllib.parse
import os

sns = boto3.client("sns")

SNS_TOPIC_ARN = os.environ["SNS_TOPIC_ARN"]


def lambda_handler(event, context):
    print("Received event:")
    print(json.dumps(event))

    for record in event["Records"]:
        bucket_name = record["s3"]["bucket"]["name"]

        file_name = urllib.parse.unquote_plus(
            record["s3"]["object"]["key"]
        )

        file_size = record["s3"]["object"].get("size", 0)
        upload_time = record["eventTime"]

        message = f"""
New customer file uploaded.

Bucket Name: {bucket_name}
File Name: {file_name}
File Size: {file_size} bytes
Upload/Event Time: {upload_time}

The file has been successfully detected by the S3 upload notification system.
"""

        print(message)

        response = sns.publish(
            TopicArn=SNS_TOPIC_ARN,
            Subject="New Customer File Uploaded",
            Message=message
        )

        print("SNS Message ID:", response["MessageId"])

    return {
        "statusCode": 200,
        "body": json.dumps("S3 event processed successfully")
    }
```

4. Select **Deploy**.

### What the code does

- `record["s3"]["bucket"]["name"]` obtains the S3 bucket name.
- `record["s3"]["object"]["key"]` obtains the S3 object key/file name.
- `urllib.parse.unquote_plus()` decodes an event object key that may be URL encoded.
- `record["s3"]["object"].get("size", 0)` obtains the object size from the event when available.
- `record["eventTime"]` obtains the S3 event timestamp.
- `sns.publish()` publishes the formatted notification to Amazon SNS.

### Checkpoint

- [ ] Python code added
- [ ] Code deployed successfully

---

# Step 7: Add the SNS Topic ARN as an Environment Variable

1. In the Lambda function, open **Configuration**.
2. Select **Environment variables**.
3. Select **Edit**.
4. Select **Add environment variable**.
5. Enter:

```text
Key: SNS_TOPIC_ARN
```

6. For the value, paste your actual SNS Topic ARN:

```text
Value: arn:aws:sns:<region>:<account-id>:cloudbinary-s3-upload-notifications
```

7. Select **Save**.

Using an environment variable keeps the topic ARN outside the application source code.

### Checkpoint

- [ ] `SNS_TOPIC_ARN` environment variable created
- [ ] Actual SNS Topic ARN used as its value

---

# Step 8: Configure the S3 Trigger

Now connect the S3 bucket to the Lambda function.

1. Open your Lambda function.
2. Select **Add trigger**.
3. Select **S3** as the source.
4. Select the bucket created earlier.
5. For the event type, choose an option equivalent to:

```text
All object create events
```

6. Acknowledge the recursive invocation warning if AWS displays it.
7. Select **Add**.

The workflow is now:

```text
S3
 |
 | Object Created
 v
Lambda
 |
 | sns:Publish
 v
SNS
 |
 v
Email
```

### Checkpoint

- [ ] S3 trigger added to Lambda
- [ ] Object create event selected

---

# Step 9: Upload a Test File

Now test the system.

1. Open **Amazon S3**.
2. Open the bucket created for this lab.
3. Select **Upload**.
4. Select **Add files**.
5. Choose a safe sample file.

Example:

```text
invoice.pdf
```

6. Select **Upload**.
7. Wait for S3 to report that the upload completed successfully.

### Expected workflow

```text
invoice.pdf
     |
     v
Amazon S3
     |
     | ObjectCreated
     v
AWS Lambda
     |
     | Extract metadata
     v
Amazon SNS
     |
     v
Email notification
```

### Checkpoint

- [ ] `invoice.pdf` uploaded successfully
- [ ] Lambda invoked automatically

---

# Step 10: Verify the Email Notification

Check the inbox associated with the SNS subscription.

You should receive an email similar to:

```text
Subject: New Customer File Uploaded

New customer file uploaded.

Bucket Name: cloudbinary-customer-files-wilson-1201
File Name: invoice.pdf
File Size: 24576 bytes
Upload/Event Time: 2026-12-01T08:30:00Z

The file has been successfully detected by the S3 upload notification system.
```

> The bucket name, size, and timestamp above are examples. Your email will contain values from your actual upload.

### Checkpoint

- [ ] Notification email received
- [ ] Bucket name is correct
- [ ] File name is correct
- [ ] File size is displayed
- [ ] Event timestamp is displayed

---

# Step 11: Verify the Lambda Execution in CloudWatch

1. Open **AWS Lambda**.
2. Open `cloudbinary-s3-upload-processor`.
3. Select **Monitor**.
4. Open the related **CloudWatch logs**.
5. Open the latest log stream.

Look for entries similar to:

```text
Received event:
```

```text
New customer file uploaded.
```

```text
SNS Message ID:
```

If these appear without an error, the Lambda function processed the event and called SNS.

---

# Troubleshooting

## Problem 1: No email received

Check:

- Is the SNS email subscription **Confirmed**?
- Is the email in a spam/junk folder?
- Does Lambda have `sns:Publish` permission?
- Is `SNS_TOPIC_ARN` set to the correct topic ARN?
- Are Lambda errors visible in CloudWatch Logs?

## Problem 2: Lambda is not executing

Check:

- Is the S3 trigger visible on the Lambda function?
- Is the correct S3 bucket configured?
- Is the trigger configured for object-created events?
- Was the file uploaded after the trigger was configured?

## Problem 3: AccessDenied when publishing to SNS

The Lambda execution role probably does not have permission to publish to the topic.

Confirm the role allows:

```text
sns:Publish
```

for the required SNS topic.

## Problem 4: `SNS_TOPIC_ARN` error

Confirm the Lambda environment variable exists exactly as:

```text
SNS_TOPIC_ARN
```

and contains your actual SNS Topic ARN.

---

# Final Validation

Complete this checklist before marking the lab complete.

- [ ] SNS topic created
- [ ] Email subscription confirmed
- [ ] S3 bucket created
- [ ] Lambda function created
- [ ] Lambda IAM permissions configured
- [ ] Python code deployed
- [ ] `SNS_TOPIC_ARN` configured
- [ ] S3 ObjectCreated trigger configured
- [ ] Test file uploaded
- [ ] Lambda executed automatically
- [ ] Notification email received
- [ ] CloudWatch logs verified

---

# Lab Result

If the test is successful, you have built an event-driven serverless application using:

```text
Amazon S3 -> AWS Lambda -> Amazon SNS -> Email
```

When a customer uploads a file, Amazon S3 automatically generates an event. AWS Lambda executes the Python function, extracts the object's metadata, and publishes a message to Amazon SNS. SNS then delivers the notification to the subscribed email address.

---

# Student Interview Explanation

> I built an event-driven AWS application for S3 file-upload notifications. When a customer uploads a file to an Amazon S3 bucket, an S3 ObjectCreated event automatically invokes an AWS Lambda function written in Python. The Lambda function extracts metadata such as the bucket name, object key, file size, and event time. It then publishes a message to an Amazon SNS topic, which sends an email notification to the operations team. I configured IAM permissions for Lambda to publish to SNS and used Amazon CloudWatch Logs to monitor and troubleshoot executions.

---

# Cleanup

After completing the lab, remove resources if they are no longer required to avoid unnecessary usage or charges.

Recommended cleanup order:

1. Delete test objects from the S3 bucket.
2. Remove the S3 trigger if needed.
3. Delete the Lambda function.
4. Delete the SNS subscription and topic.
5. Delete the S3 bucket after it is empty.
6. Review and remove lab-specific IAM permissions or roles if they are no longer used.
7. Review CloudWatch log groups and delete lab-specific logs if appropriate.

## Lab Complete

You have completed the **S3 Object Upload Notification System** lab.
