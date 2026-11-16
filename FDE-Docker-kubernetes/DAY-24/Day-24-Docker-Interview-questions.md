# Day 24: FDE Containers and Docker Interview Questions

## Purpose

This guide provides concise, interview-ready answers to six questions covering containers, Docker, Docker Compose, CI/CD, and Kubernetes.

> Note: The referenced blueprint and its page 6 Dockerfile example were not supplied. The answers below use standard Docker and Kubernetes practices and the wording visible in the interview-question screen.

---

## 1. What benefits come from moving UI, API, and database code on one EC2 instance into separate containers?

### Short interview answer

Moving the UI, API, and database into separate containers provides isolation, portability, consistent environments, independent deployment, easier recovery, and a path to independent scaling.

### Before containerization

```text
EC2 instance
├── UI code and dependencies
├── API code and dependencies
└── MySQL and database files
```

All three components share the same operating-system environment. A dependency change or failure in one component can affect the others.

### After containerization

```text
EC2 instance
├── UI container
├── API container
└── MySQL container
```

### Main benefits

1. **Isolation**
   - Each component has its own runtime and dependencies.
   - A Python package update in the API does not change the Nginx UI environment.

2. **Consistency**
   - The same image can run in development, testing, and production.
   - This reduces "works on my machine" problems.

3. **Portability**
   - Container images can run on a laptop, EC2, ECS, EKS, or another compatible platform.

4. **Independent deployment**
   - The API can be rebuilt and redeployed without rebuilding the UI or MySQL image.

5. **Reproducibility**
   - Dockerfiles record the required operating-system packages, application files, dependencies, and startup command.

6. **Recovery**
   - A failed container can be replaced using the same immutable image.

7. **Scaling**
   - Stateless UI and API services can later be scaled independently.

8. **CI/CD support**
   - A pipeline can build, test, scan, tag, publish, and deploy versioned images.

### Important limitation

Separating components into containers on one EC2 instance does not eliminate the EC2 instance as a single point of failure. Kubernetes, Amazon ECS, or another orchestrator is needed when the requirements include multi-node recovery and advanced orchestration.

### One-line takeaway

> EC2 provides the machine; containers provide isolated, portable, and reproducible application units.

---

## 2. What is the difference between virtualization and containerization?

### Virtualization

Virtualization uses a hypervisor to create virtual machines. Each virtual machine normally includes a complete guest operating system.

```text
Physical server
      |
   Hypervisor
   /       \
 VM 1      VM 2
  |          |
Guest OS   Guest OS
  |          |
 App        App
```

Examples include VMware ESXi, Microsoft Hyper-V, and virtual machines provided by cloud platforms such as Amazon EC2.

### Containerization

Containerization provides isolated application processes that share the host operating-system kernel.

```text
Linux host or EC2
        |
Container runtime
  /      |      \
 UI     API    MySQL
```

Docker Engine and containerd are examples of container runtimes.

### Comparison

| Virtual machines | Containers |
|---|---|
| Virtualize hardware | Virtualize at operating-system level |
| Normally include a guest OS | Share the host kernel |
| Usually larger | Usually smaller |
| Usually take longer to start | Usually start quickly |
| Strong machine-level separation | Process and namespace isolation |
| Managed by a hypervisor | Managed by a container runtime |

### Interview-ready answer

> A virtual machine virtualizes a complete machine and normally includes a guest operating system. A container packages the application and its dependencies while sharing the host kernel, so containers are generally lighter and faster to start.

### Important nuance

Containers and virtual machines are not mutually exclusive. A common production design runs containers inside cloud virtual machines.

---

## 3. What is a Dockerfile, and what do its common instructions do?

### Definition

A Dockerfile is a declarative text file containing the instructions Docker uses to build a container image.

```text
Dockerfile
    |
docker build
    |
    v
Container image
    |
docker run
    |
    v
Running container
```

### Example

```dockerfile
FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py .

CMD ["python", "app.py"]
```

The exact four instructions in the referenced page 6 example could not be verified. Four common instructions are explained below.

### `FROM`

```dockerfile
FROM python:3.12-slim
```

- Selects the base image.
- This example starts with a minimal image containing Python 3.12.
- A Dockerfile normally begins with `FROM`, except for allowed parser directives or an `ARG` used before `FROM`.

### `WORKDIR`

```dockerfile
WORKDIR /app
```

- Creates or selects the working directory inside the image.
- Later relative paths and commands operate from `/app`.

### `COPY`

```dockerfile
COPY app.py .
```

- Copies files from the Docker build context into the image.
- In this example, `app.py` is copied into `/app`.

### `CMD`

```dockerfile
CMD ["python", "app.py"]
```

- Defines the default command executed when a container starts.
- The JSON or exec form is preferred because signal handling is clearer than with a shell string.

### `RUN` versus `CMD`

`RUN` executes while the image is being built:

```dockerfile
RUN pip install --no-cache-dir -r requirements.txt
```

`CMD` executes by default when a container starts:

```dockerfile
CMD ["python", "app.py"]
```

### One-line takeaway

> A Dockerfile is the repeatable build recipe for a container image.

---

## 4. How does Docker Compose coordinate the UI, API, and database, and why is a volume important?

### Docker Compose purpose

Docker Compose defines and operates a multi-container application using one YAML file.

```yaml
services:
  ui:
    build: ./ui
    ports:
      - "8080:80"
    depends_on:
      - api

  api:
    build: ./api
    environment:
      DB_HOST: db
    depends_on:
      db:
        condition: service_healthy

  db:
    image: mysql:8.4
    environment:
      MYSQL_DATABASE: appdb
      MYSQL_USER: appuser
      MYSQL_PASSWORD: ${MYSQL_PASSWORD}
      MYSQL_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD}
    volumes:
      - ./mysql-data:/var/lib/mysql
    healthcheck:
      test: ["CMD-SHELL", "mysqladmin ping -h localhost -u root -p$$MYSQL_ROOT_PASSWORD"]
      interval: 10s
      timeout: 5s
      retries: 10
```

### How the services communicate

```text
Browser
   |
   v
UI service
   |
   | HTTP to api:5000
   v
API service
   |
   | MySQL protocol to db:3306
   v
MySQL service
```

Compose performs several functions:

- Creates the containers.
- Creates a default application network unless another network is declared.
- Provides service-name DNS, such as `api` and `db`.
- Supplies environment variables and configuration.
- Publishes selected container ports to the host.
- Applies dependency and health-check rules.
- Attaches volumes.

### Why `localhost` is usually wrong between containers

Inside the API container, `localhost` means the API container itself. The API should connect to the Compose service name:

```text
DB_HOST=db
DB_PORT=3306
```

### Why the volume is important

The MySQL container should be replaceable, but the database data must survive replacement.

```yaml
volumes:
  - ./mysql-data:/var/lib/mysql
```

This maps MySQL's container data directory to a host directory:

```text
MySQL container
/var/lib/mysql
      |
      v
Host
./mysql-data
```

Without persistent storage, removing a container can remove the data stored only in that container's writable layer.

### Bind mount versus named volume

Bind mount:

```yaml
- ./mysql-data:/var/lib/mysql
```

- Easy to locate during a lab.
- Directly maps a host path.
- Host permissions can create operating-system-specific issues.

Named volume:

```yaml
services:
  db:
    volumes:
      - mysql-data:/var/lib/mysql

volumes:
  mysql-data:
```

- Managed by Docker.
- Usually more portable across local Docker hosts.
- Commonly safer for ordinary Compose-managed database storage.

### Interview-ready answer

> Docker Compose defines the services, networking, configuration, startup relationships, and storage for the complete application. The volume separates persistent database data from the disposable MySQL container lifecycle.

---

## 5. What are the two phases of the Golden Pipeline?

The exact blueprint definition of “Golden Pipeline” was not available. For the architecture described in this lab, the pipeline can be clearly explained in two phases.

## Phase 1: Build and publish

```text
Developer
    |
 git push
    v
GitHub
    |
    v
AWS CodeBuild
    |
    +--> install dependencies
    +--> run tests
    +--> build images
    +--> scan images
    +--> tag images
    |
    v
Amazon ECR
```

### Phase 1 responsibilities

1. Retrieve a specific source revision.
2. Run linting, unit tests, and security checks.
3. Build the UI and API images.
4. Tag images with an immutable identifier, such as a Git commit SHA.
5. Push the approved images to Amazon ECR.
6. Optionally store reports or deployment artifacts in Amazon S3.

Example tags:

```text
day24-ui:a84f21c
day24-api:a84f21c
```

Using a commit SHA is safer than deploying only `latest`, because a commit tag identifies the exact build.

## Phase 2: Deploy and run

```text
Amazon ECR
     |
 approved image pull
     |
     v
Target EC2 or Kubernetes
     |
     v
Running application workload
```

### Phase 2 responsibilities

1. Select the approved image version.
2. Authenticate the runtime with the registry.
3. Pull the exact UI and API images.
4. Update the target environment.
5. Run health checks.
6. Route traffic to the healthy version.
7. Roll back to the previous immutable image if validation fails.

### Interview-ready answer

> Phase 1 converts source code into a tested, scanned, versioned image and stores it in a registry. Phase 2 deploys that exact image to the runtime, validates its health, and supports rollback if the release fails.

### Pipeline controls worth mentioning

- Git branch protection
- Pull-request review
- Automated tests
- Image vulnerability scanning
- Immutable image tags
- Least-privilege AWS IAM roles
- Manual approval before production when required
- Health checks and rollback
- Deployment logs and audit history

---

## 6. Explain the Kubernetes cluster, namespace, Pod, and container relationship. Why move beyond a single EC2 server?

### Resource relationship

```text
Kubernetes cluster
│
├── Namespace: day24-lab
│   │
│   ├── UI Deployment
│   │   ├── UI Pod
│   │   │   └── Nginx container
│   │   └── UI Pod
│   │       └── Nginx container
│   │
│   ├── API Deployment
│   │   ├── API Pod
│   │   │   └── Flask container
│   │   └── API Pod
│   │       └── Flask container
│   │
│   └── MySQL workload
│       └── MySQL Pod
│           └── MySQL container
│
└── Worker nodes that run the Pods
```

### Cluster

A Kubernetes cluster is the complete Kubernetes environment. It includes:

- A control plane that manages desired state and scheduling.
- Worker nodes that run Pods.
- Cluster networking, DNS, and storage integrations.

### Namespace

A namespace is a logical scope used to organize Kubernetes resources.

Examples:

```text
dev
staging
production
day24-lab
```

Namespaces help with naming, access control, policies, resource quotas, and operational organization. A namespace is not automatically a complete security boundary unless appropriate RBAC and network policies are configured.

### Pod

A Pod is Kubernetes' smallest deployable and schedulable unit.

- A Pod contains one or more containers.
- Containers in the same Pod share the Pod's network namespace and can communicate over `localhost`.
- Containers in the same Pod can mount shared volumes.
- A Pod is replaceable and should not be treated as a permanent machine.

Most ordinary application Pods contain one primary application container. Additional sidecar containers should be used only when their lifecycle is tightly coupled to the main container.

### Container

A container is the running application process created from an image, such as:

```text
day24-api:a84f21c
```

### Supporting Kubernetes resources

Pods normally operate with other resources:

- **Deployment:** maintains replicas and performs rolling updates for stateless workloads.
- **Service:** provides stable networking and DNS for a changing set of Pods.
- **ConfigMap:** stores non-secret configuration.
- **Secret:** provides sensitive configuration, subject to cluster security controls.
- **PersistentVolumeClaim:** requests persistent storage.
- **StatefulSet:** commonly used for workloads requiring stable identity or ordered behavior.
- **Ingress or Gateway:** routes external HTTP/HTTPS traffic.

### Example communication path

```text
User
  |
UI Service
  |
UI Pod
  |
API Service
  |
API Pod
  |
MySQL Service
  |
MySQL Pod
  |
PersistentVolumeClaim
```

### Why move beyond one EC2 server?

A single EC2 deployment has a host-level failure and capacity boundary:

```text
One EC2 instance
     |
UI + API + MySQL
```

If the server fails, every component on that server may become unavailable.

Kubernetes can provide:

1. **Multi-node scheduling**
   - Pods can run across multiple worker nodes.

2. **Self-healing**
   - Kubernetes replaces failed Pods and reschedules workloads when possible.

3. **Horizontal scaling**
   - Stateless UI and API workloads can run multiple replicas.

4. **Stable service discovery**
   - Services provide fixed DNS names while Pods are replaced.

5. **Rolling updates and rollback**
   - Deployments gradually replace old replicas and retain rollout history.

6. **Resource management**
   - CPU and memory requests help scheduling; limits constrain consumption.

7. **Configuration management**
   - ConfigMaps and Secrets separate runtime configuration from images.

8. **Persistent storage integration**
   - PersistentVolumeClaims connect stateful workloads to durable storage.

9. **Declarative operations**
   - Manifests express the desired state, and controllers reconcile the actual state.

### When Kubernetes is not necessary

Kubernetes adds operational complexity. Docker Compose on EC2 may be appropriate when:

- The application is small.
- Traffic is predictable.
- Brief downtime is acceptable.
- One host has enough capacity.
- The team does not need multi-node orchestration.

Kubernetes becomes more compelling when requirements include multiple replicas, multi-node availability, automated recovery, controlled rollouts, standardized service discovery, and stronger platform-level operations.

### Interview-ready answer

> A cluster contains worker nodes and the control plane. Namespaces logically organize resources. Kubernetes schedules Pods onto nodes, and each Pod contains one or more containers. We move beyond one EC2 server when the workload requires multi-node scheduling, self-healing, independent scaling, service discovery, and controlled deployments that a single host cannot provide by itself.

---

# Rapid revision table

| Interview topic | Key point |
|---|---|
| Containers | Isolation, portability, consistency, independent release |
| VM versus container | Guest OS per VM versus shared host kernel |
| Dockerfile | Repeatable recipe used to build an image |
| `FROM` | Selects the base image |
| `WORKDIR` | Sets the working directory inside the image |
| `COPY` | Copies build-context files into the image |
| `RUN` | Executes during image build |
| `CMD` | Defines the default container startup command |
| Docker Compose | Coordinates services, network, configuration, and storage |
| Volume | Preserves data outside the disposable container layer |
| Pipeline phase 1 | Test, build, scan, tag, and publish |
| Pipeline phase 2 | Deploy, validate, route traffic, and roll back |
| Cluster | Complete Kubernetes environment |
| Namespace | Logical scope for Kubernetes resources |
| Pod | Smallest deployable Kubernetes unit |
| Container | Application process inside a Pod |
| Kubernetes | Multi-node orchestration, scaling, recovery, and rollout |

---

# Practice prompts

Use these follow-up questions to prepare for deeper interviews:

1. Why should MySQL generally not expose port `3306` publicly?
2. What is the difference between a bind mount and a Docker named volume?
3. Why does `depends_on` not always guarantee that an application is ready?
4. What is the difference between `CMD` and `ENTRYPOINT`?
5. Why should images be tagged with a Git commit SHA?
6. How would an EC2 instance authenticate and pull images from Amazon ECR?
7. What is the difference between a Kubernetes Deployment and StatefulSet?
8. What happens to a Pod's IP address when the Pod is replaced?
9. Why should the API use a Kubernetes Service instead of a Pod IP?
10. When is Docker Compose a better choice than Kubernetes?

---

# Final summary

```text
Source code
    |
Dockerfile
    |
Container image
    |
Amazon ECR
    |
    +---------------------+
    |                     |
Docker Compose          Kubernetes
on one EC2 host         across cluster nodes
```

The core progression is from directly installed application components, to isolated containers, to repeatable image delivery, and finally to orchestration when availability and operational scale require it.
