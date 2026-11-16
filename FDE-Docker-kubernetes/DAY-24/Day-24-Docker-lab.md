# Day 24 Docker Lab: Containerize and Deploy a UI-API-Database Application

## Lab objective

Build a small multi-container application consisting of:

- A browser-based UI served by Nginx
- A Python Flask API
- A MySQL database
- Docker Compose for local orchestration
- A persistent host volume for MySQL data
- Tagged UI and API container images
- Documentation for storing images in Amazon ECR
- An AWS deployment-flow diagram
- A Kubernetes architecture diagram and manifests

## Architecture overview

```text
Browser
   |
   v
UI container (Nginx, port 8080)
   |
   v
Python API container (Flask, port 5000)
   |
   v
MySQL container (port 3306)
   |
   v
Persistent host storage
```

## Prerequisites

Install and confirm the following tools:

- Git
- Docker Engine or Docker Desktop
- Docker Compose v2
- A text editor such as Visual Studio Code
- Optional for Kubernetes: `kubectl` and Minikube, kind, Docker Desktop Kubernetes, or an EKS cluster
- Optional for the registry section: AWS CLI and access to Amazon ECR

Check the main tools:

```bash
docker --version
docker compose version
git --version
```

---

# Part 1: Create the project structure

## Step 1.1: Create the project directory

```bash
mkdir ui-api-db-lab
cd ui-api-db-lab
mkdir ui api mysql-data k8s
```

The completed structure will look like this:

```text
ui-api-db-lab/
├── .env.example
├── .gitignore
├── docker-compose.yml
├── README.md
├── mysql-data/
├── api/
│   ├── Dockerfile
│   ├── app.py
│   └── requirements.txt
├── ui/
│   ├── Dockerfile
│   ├── default.conf
│   └── index.html
└── k8s/
    ├── namespace.yaml
    ├── mysql.yaml
    ├── api.yaml
    └── ui.yaml
```

> Do not commit the contents of `mysql-data/`, credentials, AWS keys, or real `.env` files.

## Step 1.2: Create `.gitignore`

```bash
cat > .gitignore <<'EOF2'
mysql-data/*
!mysql-data/.gitkeep
.env
__pycache__/
*.pyc
.DS_Store
EOF2

touch mysql-data/.gitkeep
```

## Step 1.3: Create an environment template

Create `.env.example`:

```dotenv
MYSQL_ROOT_PASSWORD=change-root-password
MYSQL_DATABASE=appdb
MYSQL_USER=appuser
MYSQL_PASSWORD=change-app-password
```

Create the local file used by Docker Compose:

```bash
cp .env.example .env
```

For a real environment, replace the sample values with strong secrets. Do not commit `.env`.

---

# Part 2: Build the Python API

## Step 2.1: Create `api/requirements.txt`

```text
Flask==3.1.0
flask-cors==5.0.1
gunicorn==23.0.0
mysql-connector-python==9.2.0
```

## Step 2.2: Create `api/app.py`

```python
from flask import Flask, jsonify, request
from flask_cors import CORS
import mysql.connector
from mysql.connector import Error
import os
import time

app = Flask(__name__)
CORS(app)


def get_db_connection(max_attempts=15, delay_seconds=2):
    """Connect to MySQL, retrying while the database starts."""
    last_error = None

    for _ in range(max_attempts):
        try:
            return mysql.connector.connect(
                host=os.getenv("DB_HOST", "db"),
                port=int(os.getenv("DB_PORT", "3306")),
                user=os.getenv("DB_USER", "appuser"),
                password=os.getenv("DB_PASSWORD", "apppassword"),
                database=os.getenv("DB_NAME", "appdb"),
            )
        except Error as error:
            last_error = error
            time.sleep(delay_seconds)

    raise last_error


def initialize_database():
    connection = get_db_connection()
    cursor = connection.cursor()
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS students (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(100) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    connection.commit()
    cursor.close()
    connection.close()


@app.get("/health")
def health():
    try:
        connection = get_db_connection(max_attempts=1)
        connection.close()
        return jsonify({"status": "healthy", "database": "connected"}), 200
    except Error as error:
        return jsonify({"status": "unhealthy", "error": str(error)}), 503


@app.get("/api/students")
def list_students():
    connection = get_db_connection()
    cursor = connection.cursor(dictionary=True)
    cursor.execute("SELECT id, name, created_at FROM students ORDER BY id")
    rows = cursor.fetchall()
    cursor.close()
    connection.close()
    return jsonify(rows)


@app.post("/api/students")
def add_student():
    body = request.get_json(silent=True) or {}
    name = str(body.get("name", "")).strip()

    if not name:
        return jsonify({"error": "name is required"}), 400

    if len(name) > 100:
        return jsonify({"error": "name must be 100 characters or fewer"}), 400

    connection = get_db_connection()
    cursor = connection.cursor()
    cursor.execute("INSERT INTO students (name) VALUES (%s)", (name,))
    connection.commit()
    student_id = cursor.lastrowid
    cursor.close()
    connection.close()

    return jsonify({"id": student_id, "name": name}), 201


if __name__ == "__main__":
    initialize_database()
    app.run(host="0.0.0.0", port=5000)
else:
    initialize_database()
```

The API exposes:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Check API and database health |
| GET | `/api/students` | Return all students |
| POST | `/api/students` | Add a student from a JSON body |

## Step 2.3: Create `api/Dockerfile`

```dockerfile
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

RUN groupadd --system appgroup && useradd --system --gid appgroup appuser

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py .

USER appuser

EXPOSE 5000

CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "2", "--threads", "4", "app:app"]
```

---

# Part 3: Build the UI

## Step 3.1: Create `ui/index.html`

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>UI API Database Lab</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      max-width: 760px;
      margin: 40px auto;
      padding: 0 20px;
      color: #1f2937;
    }

    form {
      display: flex;
      gap: 8px;
      margin-bottom: 24px;
    }

    input, button {
      padding: 10px;
      font-size: 16px;
    }

    input {
      flex: 1;
    }

    button {
      cursor: pointer;
      background: #2563eb;
      color: white;
      border: 0;
      border-radius: 4px;
    }

    #message {
      min-height: 24px;
    }
  </style>
</head>
<body>
  <h1>UI → API → MySQL Demo</h1>
  <p>The UI is served by Nginx and communicates with the Flask API.</p>

  <form id="student-form">
    <input id="student-name" maxlength="100" placeholder="Enter a student name" required>
    <button type="submit">Add student</button>
  </form>

  <button id="refresh-button" type="button">Refresh students</button>
  <p id="message"></p>
  <ul id="students"></ul>

  <script>
    const studentForm = document.getElementById("student-form");
    const studentName = document.getElementById("student-name");
    const studentList = document.getElementById("students");
    const message = document.getElementById("message");
    const refreshButton = document.getElementById("refresh-button");

    async function loadStudents() {
      message.textContent = "Loading...";

      try {
        const response = await fetch("/api/students");
        if (!response.ok) throw new Error(`Request failed: ${response.status}`);

        const students = await response.json();
        studentList.innerHTML = "";

        students.forEach((student) => {
          const item = document.createElement("li");
          item.textContent = `${student.id} - ${student.name}`;
          studentList.appendChild(item);
        });

        message.textContent = `Loaded ${students.length} student(s).`;
      } catch (error) {
        message.textContent = `Unable to load students: ${error.message}`;
      }
    }

    studentForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = studentName.value.trim();
      if (!name) return;

      try {
        const response = await fetch("/api/students", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name })
        });

        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Unable to add student");

        studentName.value = "";
        await loadStudents();
      } catch (error) {
        message.textContent = error.message;
      }
    });

    refreshButton.addEventListener("click", loadStudents);
    loadStudents();
  </script>
</body>
</html>
```

## Step 3.2: Create `ui/default.conf`

Nginx will serve the UI and proxy `/api/` and `/health` requests to the API service. This avoids browser CORS and hard-coded host address problems.

```nginx
server {
    listen 80;
    server_name _;

    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://api:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /health {
        proxy_pass http://api:5000/health;
    }
}
```

## Step 3.3: Create `ui/Dockerfile`

```dockerfile
FROM nginx:1.27-alpine

COPY default.conf /etc/nginx/conf.d/default.conf
COPY index.html /usr/share/nginx/html/index.html

EXPOSE 80
```

---

# Part 4: Define the multi-container application

## Step 4.1: Create `docker-compose.yml`

```yaml
services:
  db:
    image: mysql:8.4
    restart: unless-stopped
    environment:
      MYSQL_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD}
      MYSQL_DATABASE: ${MYSQL_DATABASE}
      MYSQL_USER: ${MYSQL_USER}
      MYSQL_PASSWORD: ${MYSQL_PASSWORD}
    volumes:
      - ./mysql-data:/var/lib/mysql
    healthcheck:
      test:
        [
          "CMD-SHELL",
          "mysqladmin ping -h localhost -u root -p$$MYSQL_ROOT_PASSWORD"
        ]
      interval: 10s
      timeout: 5s
      retries: 10
      start_period: 20s
    networks:
      - app-network

  api:
    build:
      context: ./api
    image: day24-api:v1
    restart: unless-stopped
    environment:
      DB_HOST: db
      DB_PORT: 3306
      DB_USER: ${MYSQL_USER}
      DB_PASSWORD: ${MYSQL_PASSWORD}
      DB_NAME: ${MYSQL_DATABASE}
    depends_on:
      db:
        condition: service_healthy
    healthcheck:
      test:
        [
          "CMD-SHELL",
          "python -c \"import urllib.request; urllib.request.urlopen('http://localhost:5000/health')\""
        ]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 15s
    networks:
      - app-network

  ui:
    build:
      context: ./ui
    image: day24-ui:v1
    restart: unless-stopped
    ports:
      - "8080:80"
    depends_on:
      api:
        condition: service_healthy
    networks:
      - app-network

networks:
  app-network:
    driver: bridge
```

### How the services communicate

- Docker Compose creates the `app-network` bridge network.
- The UI's Nginx proxy reaches the API using the service DNS name `api` and port `5000`.
- The API reaches MySQL using the service DNS name `db` and port `3306`.
- MySQL is not published to the host because only the API needs database access.
- The user reaches the UI through host port `8080`.

### Persistent MySQL host volume

The following bind mount stores MySQL data on the host:

```yaml
volumes:
  - ./mysql-data:/var/lib/mysql
```

The container writes database files to `/var/lib/mysql`; Docker maps those files to `./mysql-data` in the project directory. Recreating the MySQL container will not remove the host data.

> `docker compose down` preserves the bind-mounted data. Deleting `mysql-data/` manually will delete the local database.

---

# Part 5: Build and run the application

## Step 5.1: Validate the Compose file

```bash
docker compose config
```

Resolve any YAML or missing environment-variable errors before continuing.

## Step 5.2: Build the images

```bash
docker compose build
```

## Step 5.3: Start the containers

```bash
docker compose up -d
```

## Step 5.4: Check container status

```bash
docker compose ps
```

Expected services:

- `db` running and healthy
- `api` running and healthy
- `ui` running with `0.0.0.0:8080->80/tcp`

## Step 5.5: Review logs

```bash
docker compose logs --tail=100
docker compose logs -f api
```

Press `Ctrl+C` to leave the live log view without stopping the containers.

---

# Part 6: Test the application

## Step 6.1: Test the health endpoint

```bash
curl http://localhost:8080/health
```

Expected response:

```json
{"database":"connected","status":"healthy"}
```

## Step 6.2: List students

```bash
curl http://localhost:8080/api/students
```

Expected initial response:

```json
[]
```

## Step 6.3: Add a student

```bash
curl -X POST http://localhost:8080/api/students \
  -H "Content-Type: application/json" \
  -d '{"name":"Alex"}'
```

Expected response:

```json
{"id":1,"name":"Alex"}
```

List the data again:

```bash
curl http://localhost:8080/api/students
```

## Step 6.4: Test through the browser

Open:

```text
http://localhost:8080
```

Add at least two sample names and confirm that the list refreshes.

## Step 6.5: Confirm container-to-container DNS

```bash
docker compose exec api getent hosts db
docker compose exec ui getent hosts api
```

Each command should return an internal container IP address.

---

# Part 7: Prove MySQL persistence

## Step 7.1: Confirm data exists

```bash
curl http://localhost:8080/api/students
```

## Step 7.2: Remove the containers

```bash
docker compose down
```

## Step 7.3: Recreate the containers

```bash
docker compose up -d
```

Wait until the services are healthy:

```bash
docker compose ps
```

## Step 7.4: Confirm data survived

```bash
curl http://localhost:8080/api/students
```

The records added earlier should still be present. Capture the before-and-after command output as evidence of persistence.

---

# Part 8: Build and tag the images

Docker Compose already assigns `day24-ui:v1` and `day24-api:v1`. You can also build explicitly:

```bash
docker build -t day24-api:v1 ./api
docker build -t day24-ui:v1 ./ui
```

Check the images:

```bash
docker image ls day24-api
docker image ls day24-ui
```

Add a reusable local tag:

```bash
docker tag day24-api:v1 day24-api:latest
docker tag day24-ui:v1 day24-ui:latest
```

For traceability, production tags should use an immutable version or Git commit SHA instead of relying only on `latest`.

Example:

```bash
GIT_SHA=$(git rev-parse --short HEAD 2>/dev/null || echo manual-build)
docker tag day24-api:v1 day24-api:${GIT_SHA}
docker tag day24-ui:v1 day24-ui:${GIT_SHA}
```

---

# Part 9: Document Amazon ECR storage

This section documents the commands. Run them only if an AWS account, AWS CLI credentials, and ECR permissions are available.

## Step 9.1: Set the AWS variables

```bash
export AWS_REGION=ap-south-1
export AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
```

## Step 9.2: Create ECR repositories

```bash
aws ecr create-repository \
  --repository-name day24-ui \
  --region "$AWS_REGION"

aws ecr create-repository \
  --repository-name day24-api \
  --region "$AWS_REGION"
```

If a repository already exists, AWS will return a repository-exists error; continue to the next step.

## Step 9.3: Authenticate Docker to ECR

```bash
aws ecr get-login-password --region "$AWS_REGION" | \
  docker login \
  --username AWS \
  --password-stdin \
  "$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com"
```

## Step 9.4: Tag the local images for ECR

```bash
docker tag day24-ui:v1 \
  "$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/day24-ui:v1"

docker tag day24-api:v1 \
  "$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/day24-api:v1"
```

## Step 9.5: Push the images

```bash
docker push \
  "$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/day24-ui:v1"

docker push \
  "$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com/day24-api:v1"
```

## Step 9.6: Verify the registry contents

```bash
aws ecr list-images \
  --repository-name day24-ui \
  --region "$AWS_REGION"

aws ecr list-images \
  --repository-name day24-api \
  --region "$AWS_REGION"
```

Recommended registry controls:

- Enable image scanning.
- Configure lifecycle rules to remove old untagged images.
- Use immutable tags for release versions.
- Give CodeBuild and EC2/EKS only the required ECR permissions.
- Do not store credentials in Dockerfiles, images, Compose files, or Git.

---

# Part 10: AWS deployment-flow diagram

Create this diagram in diagrams.net, PowerPoint, Lucidchart, or another diagramming tool.

```mermaid
flowchart LR
    DEV[Developer] -->|git push| GH[GitHub repository]
    GH -->|source webhook| CB[AWS CodeBuild]
    CB -->|build logs and artifacts| S3[Amazon S3]
    CB -->|push UI and API images| ECR[Amazon ECR]
    ECR -->|docker pull| EC2[Target Amazon EC2]
    S3 -->|optional deployment files| EC2

    subgraph HOST[Docker host on EC2]
        UI[UI container - Nginx]
        API[API container - Flask]
        DB[MySQL container]
        DATA[(Persistent host or EBS storage)]

        UI -->|HTTP /api| API
        API -->|TCP 3306| DB
        DB --> DATA
    end

    EC2 --> HOST
    USER[User browser] -->|HTTP or HTTPS| UI
```

## Flow explanation

1. A developer pushes application code and Dockerfiles to GitHub.
2. A GitHub webhook or pipeline source event starts AWS CodeBuild.
3. CodeBuild runs tests and builds the UI and API container images.
4. CodeBuild pushes the images to Amazon ECR.
5. Build or deployment artifacts may be stored in Amazon S3.
6. The target EC2 instance retrieves deployment files and pulls the approved ECR images.
7. Docker Compose starts the UI, API, and MySQL containers on EC2.
8. The UI calls the API through the Docker network, and the API connects to MySQL.
9. MySQL uses persistent host or EBS-backed storage so data survives container replacement.

> For production, put EC2 behind an Application Load Balancer, use HTTPS with AWS Certificate Manager, restrict security groups, and prefer Amazon RDS for managed MySQL where permitted.

---

# Part 11: Kubernetes architecture diagram

```mermaid
flowchart TB
    USER[User browser]

    subgraph CLUSTER[Kubernetes cluster]
        subgraph NS[Namespace: day24-lab]
            UISVC[UI Service - LoadBalancer or NodePort]
            UIPOD[UI Pod - Nginx container]
            APISVC[API Service - ClusterIP]
            APIPOD[API Pod - Flask container]
            DBService[MySQL Service - ClusterIP]
            DBPOD[MySQL Pod - MySQL container]
            PVC[PersistentVolumeClaim]
            SECRET[Kubernetes Secret]

            UISVC --> UIPOD
            UIPOD -->|HTTP via api service DNS| APISVC
            APISVC --> APIPOD
            APIPOD -->|TCP 3306 via mysql service DNS| DBService
            DBService --> DBPOD
            DBPOD --> PVC
            SECRET -. credentials .-> APIPOD
            SECRET -. credentials .-> DBPOD
        end

        PV[(PersistentVolume)]
        PVC --> PV
    end

    USER --> UISVC
    ECR[Amazon ECR or another registry] -. image pull .-> UIPOD
    ECR -. image pull .-> APIPOD
```

## Workload communication

- The UI Service exposes the UI Deployment to users.
- The UI Pod proxies `/api` traffic to the API Service.
- The API Service provides stable Kubernetes DNS and load balancing for API Pods.
- The API connects to `mysql` on TCP port `3306` through the MySQL Service.
- The MySQL Pod mounts a PersistentVolumeClaim, which binds to durable cluster storage.
- Kubernetes Secrets provide database credentials to the API and MySQL containers.
- The UI and API images are pulled from ECR or another container registry.

---

# Part 12: Create Kubernetes manifests

Replace the example ECR image names before applying the manifests. For local Minikube or kind testing, load locally built images or use a registry reachable by the cluster.

## Step 12.1: Create `k8s/namespace.yaml`

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: day24-lab
```

Apply it:

```bash
kubectl apply -f k8s/namespace.yaml
```

## Step 12.2: Create `k8s/mysql.yaml`

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: mysql-secret
  namespace: day24-lab
type: Opaque
stringData:
  MYSQL_ROOT_PASSWORD: change-root-password
  MYSQL_DATABASE: appdb
  MYSQL_USER: appuser
  MYSQL_PASSWORD: change-app-password
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: mysql-pvc
  namespace: day24-lab
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 2Gi
---
apiVersion: v1
kind: Service
metadata:
  name: mysql
  namespace: day24-lab
spec:
  selector:
    app: mysql
  ports:
    - name: mysql
      port: 3306
      targetPort: 3306
  type: ClusterIP
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: mysql
  namespace: day24-lab
spec:
  replicas: 1
  selector:
    matchLabels:
      app: mysql
  strategy:
    type: Recreate
  template:
    metadata:
      labels:
        app: mysql
    spec:
      containers:
        - name: mysql
          image: mysql:8.4
          ports:
            - containerPort: 3306
          envFrom:
            - secretRef:
                name: mysql-secret
          volumeMounts:
            - name: mysql-storage
              mountPath: /var/lib/mysql
          readinessProbe:
            exec:
              command:
                - sh
                - -c
                - mysqladmin ping -h 127.0.0.1 -u root -p"$MYSQL_ROOT_PASSWORD"
            initialDelaySeconds: 20
            periodSeconds: 10
          resources:
            requests:
              cpu: 100m
              memory: 256Mi
            limits:
              cpu: 500m
              memory: 512Mi
      volumes:
        - name: mysql-storage
          persistentVolumeClaim:
            claimName: mysql-pvc
```

> The credentials above are lab placeholders. In a real deployment, create the Secret separately through a secret manager or secure deployment process and do not commit plaintext secrets.

## Step 12.3: Create `k8s/api.yaml`

```yaml
apiVersion: v1
kind: Service
metadata:
  name: api
  namespace: day24-lab
spec:
  selector:
    app: api
  ports:
    - name: http
      port: 5000
      targetPort: 5000
  type: ClusterIP
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
  namespace: day24-lab
spec:
  replicas: 2
  selector:
    matchLabels:
      app: api
  template:
    metadata:
      labels:
        app: api
    spec:
      containers:
        - name: api
          image: ACCOUNT_ID.dkr.ecr.REGION.amazonaws.com/day24-api:v1
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 5000
          env:
            - name: DB_HOST
              value: mysql
            - name: DB_PORT
              value: "3306"
            - name: DB_NAME
              valueFrom:
                secretKeyRef:
                  name: mysql-secret
                  key: MYSQL_DATABASE
            - name: DB_USER
              valueFrom:
                secretKeyRef:
                  name: mysql-secret
                  key: MYSQL_USER
            - name: DB_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: mysql-secret
                  key: MYSQL_PASSWORD
          readinessProbe:
            httpGet:
              path: /health
              port: 5000
            initialDelaySeconds: 10
            periodSeconds: 10
          livenessProbe:
            httpGet:
              path: /health
              port: 5000
            initialDelaySeconds: 30
            periodSeconds: 20
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
            limits:
              cpu: 500m
              memory: 256Mi
```

## Step 12.4: Create `k8s/ui.yaml`

Use a Kubernetes-specific Nginx configuration when deploying the UI. The existing configuration already uses `http://api:5000`, which matches the Kubernetes API Service name.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: ui
  namespace: day24-lab
spec:
  selector:
    app: ui
  ports:
    - name: http
      port: 80
      targetPort: 80
  type: LoadBalancer
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ui
  namespace: day24-lab
spec:
  replicas: 2
  selector:
    matchLabels:
      app: ui
  template:
    metadata:
      labels:
        app: ui
    spec:
      containers:
        - name: ui
          image: ACCOUNT_ID.dkr.ecr.REGION.amazonaws.com/day24-ui:v1
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 80
          readinessProbe:
            httpGet:
              path: /
              port: 80
            initialDelaySeconds: 5
            periodSeconds: 10
          resources:
            requests:
              cpu: 50m
              memory: 64Mi
            limits:
              cpu: 200m
              memory: 128Mi
```

## Step 12.5: Apply the Kubernetes resources

First replace `ACCOUNT_ID` and `REGION` in `k8s/api.yaml` and `k8s/ui.yaml`.

Then run:

```bash
kubectl apply -f k8s/mysql.yaml
kubectl apply -f k8s/api.yaml
kubectl apply -f k8s/ui.yaml
```

## Step 12.6: Verify Kubernetes resources

```bash
kubectl get all -n day24-lab
kubectl get pvc -n day24-lab
kubectl get pods -n day24-lab -w
```

Check API logs:

```bash
kubectl logs -n day24-lab deployment/api
```

Check MySQL logs:

```bash
kubectl logs -n day24-lab deployment/mysql
```

## Step 12.7: Access the UI

For a cloud cluster with a LoadBalancer:

```bash
kubectl get service ui -n day24-lab
```

For local testing, use port forwarding:

```bash
kubectl port-forward -n day24-lab service/ui 8080:80
```

Open:

```text
http://localhost:8080
```

---

# Part 13: Troubleshooting

## Containers do not start

```bash
docker compose ps
docker compose logs --tail=200
```

Check for invalid YAML, missing `.env` values, occupied ports, or Docker daemon problems.

## Port 8080 is already in use

Change the UI mapping in `docker-compose.yml`:

```yaml
ports:
  - "8081:80"
```

Then use `http://localhost:8081`.

## API cannot connect to MySQL

Check:

```bash
docker compose logs db
docker compose logs api
docker compose exec api getent hosts db
```

Make sure:

- `DB_HOST` is `db`, not `localhost`.
- The MySQL health check is passing.
- API and database credentials match.
- Old files in `mysql-data/` are not using a different password from an earlier run.

To reset only disposable lab data:

```bash
docker compose down
rm -rf mysql-data/*
touch mysql-data/.gitkeep
docker compose up -d --build
```

> This permanently deletes the local lab database.

## UI opens but API requests fail

Check the Nginx and API logs:

```bash
docker compose logs ui
docker compose logs api
```

Test from inside the UI container:

```bash
docker compose exec ui wget -qO- http://api:5000/health
```

## Kubernetes image pull fails

```bash
kubectl describe pod -n day24-lab POD_NAME
```

Check:

- The ECR image name, tag, AWS account ID, and region.
- The node or service account has permission to pull from ECR.
- The image was successfully pushed.
- For a private non-ECR registry, an `imagePullSecret` may be required.

## Kubernetes PVC remains Pending

```bash
kubectl describe pvc mysql-pvc -n day24-lab
kubectl get storageclass
```

A default StorageClass or manually created PersistentVolume must be available.

---

# Part 14: Evidence to capture

Capture the following screenshots or outputs for the final submission:

1. Project directory tree.
2. `api/Dockerfile` and `ui/Dockerfile`.
3. `docker-compose.yml` showing all three services.
4. MySQL host-volume mapping.
5. Successful `docker compose build`.
6. `docker compose ps` with all services running or healthy.
7. Browser UI at `http://localhost:8080`.
8. Successful API health and student requests.
9. Student data before and after container recreation.
10. `docker image ls` showing the UI and API tags.
11. ECR repository/image output, or the documented ECR command flow if AWS access is unavailable.
12. AWS GitHub → CodeBuild → S3/ECR → EC2 → containers diagram.
13. Kubernetes cluster → namespace → Services → Pods → containers → persistent storage diagram.
14. `kubectl get all -n day24-lab` and `kubectl get pvc -n day24-lab`, if Kubernetes execution is required.

---

# Part 15: Submission checklist

- [ ] Created a Dockerfile for the UI.
- [ ] Created a Dockerfile for the Python API.
- [ ] Defined MySQL, API, and UI services in Docker Compose.
- [ ] Configured a persistent MySQL host volume.
- [ ] Built and tagged UI and API images.
- [ ] Documented how images are stored in Amazon ECR.
- [ ] Tested the complete UI → API → MySQL request path.
- [ ] Proved that MySQL data survives container recreation.
- [ ] Created the AWS deployment-flow diagram.
- [ ] Created the Kubernetes architecture diagram.
- [ ] Explained Kubernetes Service-based communication.
- [ ] Uploaded the guide and diagrams to Google Drive or the required repository.
- [ ] Set link access according to the instructor's submission rules.
- [ ] Submitted the share link in the task portal.

---

# Clean-up commands

Stop the Docker Compose application while preserving MySQL data:

```bash
docker compose down
```

Stop it and delete the local lab database manually:

```bash
docker compose down
rm -rf mysql-data/*
touch mysql-data/.gitkeep
```

Delete Kubernetes resources:

```bash
kubectl delete namespace day24-lab
```

Delete local images if no longer needed:

```bash
docker image rm day24-ui:v1 day24-ui:latest
docker image rm day24-api:v1 day24-api:latest
```

---

# Final result

At the end of this lab, the application follows this path:

```text
Local development
    |
    v
Dockerfiles
    |
    v
Docker Compose: UI + API + MySQL
    |
    v
Tagged container images
    |
    v
Amazon ECR
    |
    +----------------------+
    |                      |
    v                      v
EC2 Docker deployment   Kubernetes deployment
```

The completed lab demonstrates container image creation, multi-container networking, persistent database storage, registry preparation, AWS deployment design, and Kubernetes workload communication.
