# FDE-CB-DAY-30 Lab Completion

## Build a Self-Hosted Kubernetes v1.31 Cluster Using a Golden AMI

## Objective

Build and validate a three-node self-hosted Kubernetes cluster on AWS EC2:

- One Control Plane
- Two Worker Nodes
- Kubernetes `v1.31`
- containerd runtime
- Flannel CNI
- Pod CIDR `10.244.0.0/16`

## Final Cluster

| Node | Role | Status | Internal IP | Kubernetes | Runtime |
|---|---|---|---|---|---|
| `control-plane` | Control Plane | Ready | `172.31.18.39` | `v1.31.14` | `containerd://2.2.2` |
| `worker-1` | Worker | Ready | `172.31.40.98` | `v1.31.14` | `containerd://2.2.2` |
| `worker-2` | Worker | Ready | `172.31.16.35` | `v1.31.14` | `containerd://2.2.2` |

---

# Step-by-Step Execution

## Step 1: Design the architecture

The target architecture consists of one Control Plane and two Worker Nodes in the same AWS network environment.

```text
                         AWS VPC
                            |
        +-------------------+-------------------+
        |                   |                   |
        v                   v                   v
+----------------+   +--------------+    +--------------+
| control-plane  |   |   worker-1   |    |   worker-2   |
| 172.31.18.39   |   | 172.31.40.98 |    | 172.31.16.35 |
| API server     |   | kubelet      |    | kubelet      |
| etcd           |   | kube-proxy   |    | kube-proxy   |
| scheduler      |   | containerd   |    | containerd   |
| controllers    |   | Pods         |    | Pods         |
+----------------+   +--------------+    +--------------+
        |                   |                   |
        +-------------------+-------------------+
                            |
                 Flannel: 10.244.0.0/16
```

**Status:** Completed.

---

## Step 2: Provision the base EC2 instance

A base EC2 instance was provisioned to prepare a reusable Kubernetes node image.

Blueprint requirements:

- Ubuntu 22.04 or 24.04
- Minimum 2 vCPU and 4 GB RAM
- Recommended 4 vCPU and 16 GB RAM
- 30 GB disk
- Common VPC/network environment
- Required Kubernetes traffic allowed between nodes
- SSH restricted to a trusted source

Record the following AWS details:

```text
AWS Region:
VPC ID:
Subnet ID:
Base AMI ID:
Instance type:
Security Group ID:
Key pair:
Root disk size:
```

Example connection:

```bash
ssh -i <key-file.pem> ubuntu@<public-ip-or-dns>
```

**Status:** Completed.

---

## Step 3: Prepare the operating system

### Disable swap

```bash
sudo swapoff -a
sudo cp /etc/fstab /etc/fstab.bak
sudo sed -i '/\sswap\s/s/^/#/' /etc/fstab
```

Verify that no swap is active:

```bash
swapon --show
```

Expected: no output.

### Load required kernel modules

```bash
cat <<EOF | sudo tee /etc/modules-load.d/k8s.conf
overlay
br_netfilter
EOF

sudo modprobe overlay
sudo modprobe br_netfilter
```

Verify:

```bash
lsmod | grep -E 'overlay|br_netfilter'
```

Actual validation confirmed both `overlay` and `br_netfilter` were loaded.

### Enable Kubernetes networking prerequisites

```bash
cat <<EOF | sudo tee /etc/sysctl.d/k8s.conf
net.bridge.bridge-nf-call-iptables = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward = 1
EOF

sudo sysctl --system
```

Verify:

```bash
sysctl net.ipv4.ip_forward
sysctl net.bridge.bridge-nf-call-iptables
```

Actual result included:

```text
net.ipv4.ip_forward = 1
```

**Status:** Swap disabled, modules loaded, and networking settings enabled.

---

## Step 4: Install and configure containerd

```bash
sudo apt-get update
sudo apt-get install -y containerd
sudo mkdir -p /etc/containerd
containerd config default | sudo tee /etc/containerd/config.toml >/dev/null
sudo sed -i 's/SystemdCgroup = false/SystemdCgroup = true/' /etc/containerd/config.toml
sudo systemctl restart containerd
sudo systemctl enable containerd
```

Verify:

```bash
sudo systemctl is-active containerd
grep SystemdCgroup /etc/containerd/config.toml
```

Actual service status:

```text
active
```

Required configuration:

```text
SystemdCgroup = true
```

**Status:** containerd installed, configured, enabled, and running.

---

## Step 5: Install Kubernetes v1.31 packages

Install prerequisites and add the Kubernetes repository:

```bash
sudo apt-get update
sudo apt-get install -y apt-transport-https ca-certificates curl gpg
sudo mkdir -p /etc/apt/keyrings

curl -fsSL https://pkgs.k8s.io/core:/stable:/v1.31/deb/Release.key \
  | sudo gpg --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg

echo 'deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/v1.31/deb/ /' \
  | sudo tee /etc/apt/sources.list.d/kubernetes.list
```

Install and hold the packages:

```bash
sudo apt-get update
sudo apt-get install -y kubelet kubeadm kubectl
sudo apt-mark hold kubelet kubeadm kubectl
```

Verify:

```bash
kubeadm version
kubectl version --client
kubelet --version
```

Final cluster version:

```text
v1.31.14
```

**Status:** Kubernetes v1.31 tools installed and package versions held.

---

## Step 6: Create the Golden AMI and launch the nodes

The Golden AMI was created after the common configuration was complete and before running `kubeadm init`.

The common image contained:

- Ubuntu OS configuration
- Swap disabled
- Required kernel modules and sysctl settings
- containerd
- Kubernetes v1.31 packages

Three instances were launched and assigned these hostnames:

```text
control-plane
worker-1
worker-2
```

Example hostname commands:

```bash
sudo hostnamectl set-hostname control-plane
sudo hostnamectl set-hostname worker-1
sudo hostnamectl set-hostname worker-2
```

Only run the command matching the node. Verify with:

```bash
hostname
```

**Status:** Golden AMI workflow completed and three nodes launched.

---

## Step 7: Initialize the Control Plane

Confirm the Control Plane private IP:

```bash
ip -4 addr
```

Actual private IP:

```text
172.31.18.39
```

Initialize Kubernetes:

```bash
sudo kubeadm init \
  --apiserver-advertise-address=172.31.18.39 \
  --pod-network-cidr=10.244.0.0/16
```

### Resolved issue: conntrack missing

The first preflight check failed with:

```text
[ERROR FileExisting-conntrack]: conntrack not found in system path
```

The dependency was installed:

```bash
sudo apt-get update
sudo apt-get install -y conntrack
```

Verify:

```bash
which conntrack
conntrack --version
```

Actual result:

```text
/usr/sbin/conntrack
conntrack v1.4.9 (conntrack-tools)
```

The prerequisites were rechecked:

```bash
sudo systemctl is-active containerd
swapon --show
sysctl net.ipv4.ip_forward
lsmod | grep -E 'overlay|br_netfilter'
ip -4 addr
```

The initialization command was rerun successfully. Kubernetes selected `v1.31.14` and reported:

```text
Your Kubernetes control-plane has initialized successfully!
```

A containerd sandbox-image warning was shown, but it was non-fatal.

**Status:** Control Plane initialized using `172.31.18.39` and Pod CIDR `10.244.0.0/16`.

---

## Step 8: Configure kubectl

Run as the regular Ubuntu user:

```bash
mkdir -p $HOME/.kube
sudo cp /etc/kubernetes/admin.conf $HOME/.kube/config
sudo chown $(id -u):$(id -g) $HOME/.kube/config
```

Initial check:

```bash
kubectl get nodes
```

Before installing the CNI, the expected state was:

```text
control-plane   NotReady   control-plane   v1.31.14
```

This was normal because Pod networking was not installed yet.

**Status:** kubectl configured successfully.

---

## Step 9: Install Flannel networking

Install Flannel using the runbook manifest. The upstream command used was:

```bash
kubectl apply -f https://github.com/flannel-io/flannel/releases/latest/download/kube-flannel.yml
```

Monitor Flannel:

```bash
kubectl get pods -n kube-flannel -w
```

Validate:

```bash
kubectl get pods -A
kubectl get nodes
```

Successful components included:

```text
kube-flannel   kube-flannel-ds-xst4k                   1/1   Running
kube-system    coredns-7c65d6cfc9-hwcl9                1/1   Running
kube-system    coredns-7c65d6cfc9-x4dxf                1/1   Running
kube-system    etcd-control-plane                      1/1   Running
kube-system    kube-apiserver-control-plane            1/1   Running
kube-system    kube-controller-manager-control-plane   1/1   Running
kube-system    kube-proxy-2bkzd                        1/1   Running
kube-system    kube-scheduler-control-plane            1/1   Running
```

The Control Plane changed to `Ready`.

**Status:** Flannel and CoreDNS running; Control Plane ready.

---

## Step 10: Join worker-1 and worker-2

Generate a fresh worker join command on the Control Plane:

```bash
sudo kubeadm token create --print-join-command
```

The command uses this format:

```bash
sudo kubeadm join 172.31.18.39:6443 \
  --token <temporary-token> \
  --discovery-token-ca-cert-hash sha256:<ca-certificate-hash>
```

The actual token is excluded because it is a temporary credential.

Before joining each worker, verify:

```bash
hostname
sudo systemctl is-active containerd
swapon --show
which conntrack
kubeadm version
```

If necessary, install `conntrack`:

```bash
sudo apt-get update
sudo apt-get install -y conntrack
```

Run the fresh join command on both `worker-1` and `worker-2`.

**Status:** Both Worker Nodes joined successfully.

---

## Step 11: Validate the complete cluster

Run on the Control Plane:

```bash
kubectl get nodes -o wide
```

Actual final result:

```text
NAME            STATUS   ROLES           VERSION    INTERNAL-IP
control-plane   Ready    control-plane   v1.31.14   172.31.18.39
worker-1        Ready    <none>          v1.31.14   172.31.40.98
worker-2        Ready    <none>          v1.31.14   172.31.16.35
```

The full output also reported:

```text
OS-IMAGE:           Ubuntu 26.04.1 LTS
KERNEL-VERSION:     7.0.0-1016-aws
CONTAINER-RUNTIME:  containerd://2.2.2
```

Additional evidence commands:

```bash
kubectl get pods -A -o wide
kubectl get pods -n kube-flannel -o wide
kubectl get pods -n kube-system -o wide
kubectl version
kubectl cluster-info
```

Validation achieved:

- All three nodes registered
- All three nodes in `Ready` state
- Kubernetes `v1.31.14` on every node
- Flannel running
- CoreDNS running
- Control Plane services running
- containerd used as the runtime

**Status:** Three-node cluster successfully validated.

---

## Step 12: Document the Golden AMI workflow and comparison

### Golden AMI workflow

The Golden AMI supplied a consistent, reusable node baseline containing the OS prerequisites, kernel settings, containerd, and Kubernetes packages. Cluster-specific certificates and state were not added before the image was created. This avoided repeating the common setup manually for every node.

### Self-hosted versus managed Kubernetes

In this self-hosted cluster, the administrator manages the Control Plane, etcd, networking, certificates, upgrades, backups, security, availability, nodes, and troubleshooting.

With Amazon EKS, Azure Kubernetes Service, or Google Kubernetes Engine, the cloud provider manages major Control Plane responsibilities. The customer continues to manage applications, access, networking choices, add-ons, and compute capacity.

Self-hosted Kubernetes provides greater infrastructure control, while managed Kubernetes reduces Control Plane operational effort.

**Status:** Documentation completed.

---

# Troubleshooting Record

## Missing conntrack

Error:

```text
[ERROR FileExisting-conntrack]: conntrack not found in system path
```

Resolution:

```bash
sudo apt-get update
sudo apt-get install -y conntrack
```

The error was corrected rather than bypassed with `--ignore-preflight-errors`.

## Control Plane temporarily NotReady

The Control Plane was initially `NotReady` after `kubeadm init`. This was expected because no CNI was installed. Installing Flannel allowed the node and CoreDNS to become healthy.

## Sandbox-image warning

`kubeadm init` showed a containerd sandbox-image warning. The warning was non-fatal and did not block initialization. The Kubernetes-recommended pause image should be used when standardizing the final containerd configuration.

## Join-token security

Bootstrap join tokens are temporary credentials. Generate a fresh token before enrollment and do not place real tokens in reports, repositories, tickets, or shared screenshots.

---

# Completion Checklist

- [x] One Control Plane and two Worker Nodes designed
- [x] Base EC2 configuration prepared
- [x] Swap disabled
- [x] `overlay` and `br_netfilter` loaded
- [x] IPv4 forwarding enabled
- [x] containerd installed and active
- [x] `SystemdCgroup = true` configured
- [x] Kubernetes v1.31 repository added
- [x] `kubelet`, `kubeadm`, and `kubectl` installed
- [x] Kubernetes package versions held
- [x] Golden AMI/common image prepared
- [x] Three instances launched and named
- [x] Control Plane initialized
- [x] Missing `conntrack` resolved
- [x] kubectl configured
- [x] Flannel installed
- [x] CoreDNS running
- [x] `worker-1` joined
- [x] `worker-2` joined
- [x] All three nodes registered and Ready
- [x] Kubernetes version recorded as `v1.31.14`
- [x] Golden image workflow documented
- [x] Self-hosted versus managed comparison documented

---

# Compliance Observation

The blueprint specified Ubuntu 22.04 or 24.04, but the final node output reported Ubuntu 26.04.1 LTS. The cluster is healthy, but the report must state the actual OS accurately. If exact blueprint compliance is mandatory, rebuild the Golden AMI and nodes with Ubuntu 22.04 or 24.04.

# Final Result

A three-node self-hosted Kubernetes cluster was successfully built and validated on AWS EC2 using a Golden AMI workflow. The cluster runs Kubernetes `v1.31.14`, uses containerd, and uses Flannel with Pod CIDR `10.244.0.0/16`.

```text
control-plane   Ready   172.31.18.39   v1.31.14
worker-1        Ready   172.31.40.98   v1.31.14
worker-2        Ready   172.31.16.35   v1.31.14
```
