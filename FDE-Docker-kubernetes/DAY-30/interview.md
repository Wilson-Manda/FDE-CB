# FDE Kubernetes Interview Preparation

## Lab Summary

A three-node, self-hosted Kubernetes cluster was built on AWS EC2 using a Golden AMI workflow:

- **Control Plane:** `control-plane` (`172.31.18.39`)
- **Worker Node 1:** `worker-1` (`172.31.40.98`)
- **Worker Node 2:** `worker-2` (`172.31.16.35`)
- **Kubernetes version:** `v1.31.14`
- **Container runtime:** `containerd://2.2.2`
- **Pod network:** Flannel with CIDR `10.244.0.0/16`

---

## 1. Compare self-hosted Kubernetes with managed Kubernetes services

### Self-hosted Kubernetes

In self-hosted Kubernetes, the organization installs and manages the entire cluster. This includes:

- Control Plane components
- etcd and its backups
- Worker Nodes
- Container runtime
- Cluster networking
- Security and certificates
- Kubernetes upgrades
- Monitoring and troubleshooting
- High availability and disaster recovery

In this lab, the cluster was self-hosted because Kubernetes was manually installed and configured on AWS EC2 instances using `kubeadm`.

### Managed Kubernetes

In a managed service such as Amazon EKS, Azure Kubernetes Service, or Google Kubernetes Engine, the cloud provider manages major Control Plane responsibilities. The customer mainly manages workloads, Worker Node capacity, networking choices, access control, and application configuration.

### Interview answer

> Self-hosted Kubernetes provides more infrastructure control, but the administrator is responsible for operating the Control Plane, etcd, networking, upgrades, security, and recovery. Managed Kubernetes reduces operational effort because the cloud provider manages the Control Plane, although the customer still manages applications and many cluster-level configurations.

---

## 2. Explain the roles of kube-apiserver, etcd, kube-scheduler, and kube-controller-manager

### kube-apiserver

The API server is the front door of Kubernetes. Commands from `kubectl` and requests from other Kubernetes components go through the API server.

Example:

```bash
kubectl get nodes
```

### etcd

`etcd` is the key-value database that stores the cluster's configuration and current state, including information about nodes, Pods, Services, Secrets, and other Kubernetes objects.

### kube-scheduler

The scheduler decides which suitable Worker Node should run a newly created Pod. It considers factors such as available CPU and memory, scheduling constraints, taints, tolerations, and affinity rules.

### kube-controller-manager

The controller manager runs controllers that continuously compare the desired state with the actual state. For example, if a Deployment requires three replicas and one Pod fails, a controller works to restore the required number of replicas.

### Memory aid

- **API server:** communication and validation
- **etcd:** cluster-state storage
- **Scheduler:** Pod placement
- **Controller manager:** desired-state maintenance

---

## 3. Describe the Worker Node components and their roles

### kubelet

The kubelet is an agent running on every node. It communicates with the Control Plane and makes sure the Pods assigned to the node are running correctly.

### Container runtime

The container runtime downloads container images and starts and stops containers. This cluster uses **containerd**.

### kube-proxy

`kube-proxy` supports Kubernetes Service networking. It configures network rules that direct traffic to the correct backend Pods.

### Pods and containers

Pods are the smallest deployable Kubernetes units. A Pod contains one or more containers that share networking and storage resources.

```text
Worker Node
├── kubelet
├── kube-proxy
└── containerd
    └── Pods
        └── Containers
```

---

## 4. What infrastructure and OS prerequisites does the blueprint specify?

The lab blueprint specifies:

- One Control Plane and two Worker Nodes
- AWS EC2 instances
- A common Ubuntu base machine image
- Ubuntu 22.04 or 24.04 in the original blueprint
- At least 2 vCPU, 4 GB RAM, and 30 GB disk per node
- Recommended 4 vCPU and 16 GB RAM per node
- Network connectivity between all nodes
- Security-group access for required Kubernetes traffic
- Swap disabled
- `overlay` and `br_netfilter` kernel modules loaded
- IPv4 forwarding enabled
- containerd installed and enabled
- `kubelet`, `kubeadm`, and `kubectl` v1.31 installed
- Kubernetes package versions held to prevent unintended upgrades

Required networking configuration included:

```text
net.bridge.bridge-nf-call-iptables = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward = 1
```

### Lab observation

The completed nodes reported Ubuntu 26.04.1 LTS, although the original task specified Ubuntu 22.04 or 24.04. The Kubernetes cluster was healthy, but this OS difference should be recorded accurately in the report.

---

## 5. Why are SystemdCgroup = true and Kubernetes package version locking important?

### SystemdCgroup = true

Linux control groups, or cgroups, control how CPU and memory are allocated to processes and containers.

The containerd configuration was set to:

```toml
SystemdCgroup = true
```

This aligns containerd's cgroup driver with the systemd-based configuration used by the kubelet and operating system. Using consistent cgroup management reduces runtime and node-stability problems.

### Kubernetes version locking

The Kubernetes packages were held using:

```bash
sudo apt-mark hold kubelet kubeadm kubectl
```

Version locking prevents routine operating-system updates from unexpectedly upgrading Kubernetes components. Kubernetes upgrades should be planned and performed in a supported order to avoid component-version mismatches and service interruption.

### Interview answer

> `SystemdCgroup = true` keeps containerd and kubelet aligned on systemd-based resource management. Version locking prevents accidental package upgrades and keeps the cluster on a predictable, tested Kubernetes version.

---

## 6. Walk through Control Plane initialization, worker joining, and final validation

### Step 1: Initialize the Control Plane

The Control Plane private IP was identified as `172.31.18.39`.

The cluster was initialized using:

```bash
sudo kubeadm init \
  --apiserver-advertise-address=172.31.18.39 \
  --pod-network-cidr=10.244.0.0/16
```

A preflight check initially reported that `conntrack` was missing. It was corrected with:

```bash
sudo apt-get update
sudo apt-get install -y conntrack
```

After the dependency was installed, the Control Plane initialized successfully with Kubernetes `v1.31.14`.

### Step 2: Configure kubectl

The Ubuntu user's Kubernetes configuration was created with:

```bash
mkdir -p $HOME/.kube
sudo cp /etc/kubernetes/admin.conf $HOME/.kube/config
sudo chown $(id -u):$(id -g) $HOME/.kube/config
```

### Step 3: Install Flannel

Flannel was installed as the Container Network Interface plugin. It uses the Pod network CIDR `10.244.0.0/16`.

Before installing the CNI, the Control Plane was `NotReady`. After Flannel started, the Control Plane and CoreDNS Pods became healthy and the node changed to `Ready`.

### Step 4: Generate the worker join command

A fresh worker join command was generated on the Control Plane:

```bash
sudo kubeadm token create --print-join-command
```

The generated `kubeadm join` command was run with `sudo` on both `worker-1` and `worker-2`.

> Join tokens should be treated as temporary credentials and should not be included in reports or shared publicly.

### Step 5: Validate the cluster

The cluster was checked using:

```bash
kubectl get nodes -o wide
kubectl get pods -A
```

Final node status:

| Node | Role | Status | Internal IP | Kubernetes version |
|---|---|---|---|---|
| `control-plane` | Control Plane | Ready | `172.31.18.39` | `v1.31.14` |
| `worker-1` | Worker | Ready | `172.31.40.98` | `v1.31.14` |
| `worker-2` | Worker | Ready | `172.31.16.35` | `v1.31.14` |

The Flannel, CoreDNS, API server, etcd, scheduler, controller manager, and kube-proxy components were verified as running.

### Interview answer

> I prepared a Golden AMI containing the common operating-system configuration, containerd, and Kubernetes v1.31 packages. I launched one Control Plane and two Worker Nodes from the common configuration. I initialized the Control Plane with `kubeadm init`, using private IP `172.31.18.39` and Pod CIDR `10.244.0.0/16`. I configured kubectl, installed Flannel, generated a new join command, and joined both workers. Finally, I verified the cluster with `kubectl get nodes -o wide`; all three nodes were Ready and running Kubernetes `v1.31.14`.

---

## Quick Revision Guide

1. **Self-hosted vs managed:** level of operational responsibility
2. **Control Plane:** API server, etcd, scheduler, controller manager
3. **Worker Node:** kubelet, kube-proxy, containerd, and Pods
4. **Prerequisites:** compute, networking, swap, kernel modules, sysctl, and packages
5. **Stability:** systemd cgroups and controlled version upgrades
6. **Workflow:** prepare, initialize, configure CNI, join workers, and validate

## Final One-Line Summary

A three-node self-hosted Kubernetes `v1.31.14` cluster was successfully built on AWS EC2 using a Golden AMI, containerd, kubeadm, and Flannel, with one Control Plane and two Worker Nodes in the `Ready` state.
