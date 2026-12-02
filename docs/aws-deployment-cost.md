# So sánh chi phí triển khai AWS và Azure cho EDU APP Nihongo

Tài liệu này so sánh phương án triển khai trên **AWS và Azure** dựa trên:

- stack trong [docker-compose.yml](../docker-compose.yml);
- cấu hình ECS/RDS/Kafka/Kubernetes được mô tả trong [infra/](../infra/);
- vùng tham khảo AWS `ap-southeast-1` (Singapore) và Azure `Southeast Asia` (Singapore).

Giá cloud thay đổi theo vùng, SKU, mức sử dụng và thỏa thuận thanh toán. Mọi con số dưới đây là **ước tính sơ bộ để lập ngân sách**, không phải báo giá ràng buộc. Kiểm tra cấu hình thực tế bằng [AWS Pricing Calculator](https://calculator.aws/) hoặc [Azure Pricing Calculator](https://azure.microsoft.com/pricing/calculator/) trước khi mua.

---

## 1. Đề xuất kiến trúc

Đây là kiến trúc production cân bằng chi phí và vận hành:

```text
Route 53
  │
  ▼
CloudFront ───── S3 (ảnh, media)
  │
  ▼
Application Load Balancer
  │
  ├── ECS Fargate: Next.js
  └── ECS Fargate: API Gateway + các service NestJS
            │
            ├── RDS PostgreSQL
            ├── ElastiCache Redis
            ├── MongoDB Atlas hoặc Amazon DocumentDB
            ├── Amazon MSK hoặc SQS/SNS
            └── LiveKit/Coturn trên EC2 nếu cần voice/video
```

Các tài nguyên khuyến nghị:

| Tài nguyên | Bắt đầu nên dùng | Dùng sau |
|---|---|---|
| Web Next.js | ECS Fargate hoặc App Runner | ECS + CloudFront |
| API và microservices | ECS Fargate | ECS với Auto Scaling |
| PostgreSQL | RDS PostgreSQL | RDS Multi-AZ hoặc Aurora |
| Redis | ElastiCache | Cluster ElastiCache |
| Kafka | Chạy Kafka container nhỏ lúc đầu | Amazon MSK |
| MongoDB | MongoDB Atlas | Amazon DocumentDB |
| File/media | S3 | S3 + CloudFront |
| Domain/TLS | Route 53 + ACM | CloudFront + ALB |
| Video/voice | EC2 cho LiveKit/Coturn | Managed LiveKit hoặc EC2 riêng |
| Secrets | Secrets Manager hoặc SSM Parameter Store | Secrets Manager |

Không nên mua EKS hoặc AKS ngay từ đầu nếu đội chỉ có một vài người: ECS Fargate, Azure Container Apps hoặc một VM chạy Docker Compose thường đơn giản hơn.

---

## 2. Ba mức triển khai

Ước tính theo USD/tháng, chưa tính thuế và traffic vượt mức.

### Mức A: Demo hoặc người dùng thử

Chạy Docker Compose trên EC2, dùng RDS PostgreSQL nhỏ:

| Tài nguyên | Cấu hình tham khảo | Chi phí/tháng |
|---|---|---:|
| EC2 | `t4g.small`, 2 vCPU, 2 GB RAM | 12–25 USD |
| RDS PostgreSQL | `db.t4g.micro`, 20 GB SSD | 20–40 USD |
| Redis/Mongo/Kafka | Chạy container trên EC2 | dung lượng EBS tăng thêm |
| Elastic IP | 1 địa chỉ cố định | thường miễn phí khi gắn EC2 |
| S3 | vài GB + vài nghìn request | 1–5 USD |
| CloudWatch Logs | 5–20 GB/tháng | 3–15 USD |
| ALB | Nếu dùng thay NAT/nginx | 20–25 USD |
| Domain/DNS | 1 domain + Route 53 | ~1–3 USD/tháng |
| **Tổng dự kiến** | | **~50–130 USD/tháng** |

Mức này phù hợp demo, test nội bộ và ít traffic. Không đáng dùng cho production quan trọng; PostgreSQL nên tự backup và giám sát.

### Mức B: Production nhỏ

Khuyên dùng cho dự án mới có người dùng thật:

| Tài nguyên | Cấu hình tham khảo | Chi phí/tháng |
|---|---|---:|
| ECS Fargate | 2–4 task, 0.25–0.5 vCPU mỗi task | 30–80 USD |
| RDS PostgreSQL | `db.t4g.small`, Single-AZ | 35–70 USD |
| ElastiCache Redis | `cache.t4g.micro` | 15–25 USD |
| ALB | 1 load balancer | 20–25 USD |
| NAT Gateway | 1 gateway, traffic thấp | 35–70 USD |
| S3/CloudFront | Media thấp đến trung bình | 5–30 USD |
| MongoDB Atlas hoặc DocumentDB | Cluster nhỏ | 25–100 USD |
| Kafka/MSK hoặc Kafka container | ưu tiên container trước | 0–150 USD |
| CloudWatch/ECR/Secrets | log, image, secret | 10–40 USD |
| **Tổng dự kiến** | | **~175–490 USD/tháng** |

Chọn mức này nếu cần:

- có thể deploy không gián đoạn;
- có backup và monitoring;
- chạy nhiều service song song;
- đang có 500–5.000 người dùng hoạt động.

### Mức C: Production có sẵn sàng chịu lỗi

| Tài nguyên | Cấu hình tham khảo | Chi phí/tháng |
|---|---|---:|
| ECS Fargate, nhiều AZ | Auto Scaling | 150–500 USD |
| RDS PostgreSQL | Multi-AZ, `db.t4g.medium` trở lên | 150–500 USD |
| ElastiCache Redis | Multi-AZ / replication | 60–200 USD |
| Amazon MSK | ít nhất 2–3 broker | 300–1.000 USD |
| ALB/NAT/CloudFront | traffic production | 100–300 USD |
| MongoDB Atlas hoặc DocumentDB | cluster HA | 100–500 USD |
| LiveKit/Coturn EC2 | 1–3 node tùy traffic | 50–300 USD |
| Monitoring, backup, logs | CloudWatch, S3 | 50–200 USD |
| **Tổng dự kiến** | | **~860–3.500 USD/tháng** |

MSK, Multi-AZ, NAT và LiveKit là các hạng mục dễ làm chi phí tăng. Chỉ mua khi đã đo tải và có yêu cầu uptime cụ thể.

---

## 3. Thứ tự mua để không lãng phí

### Giai đoạn 1: chạy và xác nhận

1. Một domain, đặt DNS trong Route 53 hoặc Cloudflare.
2. Một EC2 `t4g.small` hoặc `t4g.medium`.
3. RDS PostgreSQL `db.t4g.micro/small`.
4. Redis chạy container trước.
5. MongoDB Atlas hoặc container MongoDB trước.
6. Kafka chạy container trước.
7. S3 cho upload.
8. ACM certificate miễn phí cho domain.
9. AWS Budgets và CloudWatch alarm.

Ước tính **50–150 USD/tháng**.

### Giai đoạn 2: production nhỏ

Sau khi người dùng thật xuất hiện:

- chuyển Next.js và API sang ECS;
- chuyển Redis sang ElastiCache;
- chuyển MongoDB sang Atlas/DocumentDB;
- giữ Kafka container nếu traffic còn nhỏ;
- dùng RDS backup và Multi-AZ khi có nhu cầu HA;
- dùng S3 + CloudFront thay đường dẫn public trực tiếp.

Ước tính **175–490 USD/tháng**.

### Giai đoạn 3: quy mô

- Amazon MSK thay Kafka container;
- ECS Auto Scaling;
- RDS Multi-AZ hoặc read replica;
- ElastiCache replication;
- riêng network/cluster cho LiveKit;
- CloudWatch/X-Ray hoặc Managed Grafana/Prometheus;
- backup cross-region nếu dữ liệu quan trọng.

Ước tính **860 USD/tháng trở lên**.

---

## 4. Các khoản có thể phát sinh ngoài bảng giá máy chủ

| Khoản | Cần lưu ý |
|---|---|
| NAT Gateway | tính tiền cho mỗi giờ và cho GB traffic; có thể lớn nếu service tải/push nhiều |
| ALB | tính tiền theo giờ và LCU theo traffic |
| S3 | tính storage, PUT/GET, egress ra Internet |
| CloudFront | giá rẻ hơn khi cache tốt; traffic ra Internet tăng theo traffic media |
| RDS backup | lượng backup vượt phần free/retention có thể tính phí |
| CloudWatch Logs | ingest log/GB và retention dài làm hóa đơn tăng |
| EC2 EBS | volume, snapshot, IOPS |
| ELB Idle | một ALB vẫn tính phí khi không có traffic |
| Bandwidth | traffic ra Internet, TURN/voice/video có thể tốn nhiều |
| MongoDB Atlas | phí riêng ngoài AWS, thường tính bằng cluster và backup |
| Tên miền | mua ngoài AWS hoặc trong Route 53 |
| Stripe | thường tính theo giao dịch, không tính phí AWS |
| Brevo/Azure Speech | có gói riêng ngoài AWS |

---

## 5. Cách tạo ngân sách AWS

Trước khi tạo resource:

1. Tạo Billing Alarm/Budget.
2. Đặt cảnh báo 50%, 80%, 100%.
3. Với thử nghiệm, đặt Zero spend budget.
4. Gắn tag cho mọi resource:
   - `Project=edu-app-nihongo`
   - `Environment=dev|staging|prod`
   - `Owner=<tên>`
   - `CostCenter=learning|production`
5. Không để NAT Gateway, ALB, RDS và EC2 chỉ chạy test cả tháng.
6. Nhớ `terraform destroy` hoặc tắt resource sau demo.

Tạo budget bằng AWS Budgets:

- [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html)
- [Cost Explorer](https://aws.amazon.com/aws-cost-management/aws-cost-explorer/)
- [AWS Pricing Calculator](https://calculator.aws/)

---

## 6. Kiểm tra chi phí theo từng dịch vụ

Dùng các trang chính thức để nhập cấu hình đúng vùng:

- [EC2 On-Demand pricing](https://aws.amazon.com/ec2/pricing/on-demand/)
- [EC2 t4g instance pricing](https://aws.amazon.com/ec2/instance-types/t4/)
- [ECS pricing](https://aws.amazon.com/ecs/pricing/)
- [Fargate pricing](https://aws.amazon.com/fargate/pricing/)
- [RDS for PostgreSQL pricing](https://aws.amazon.com/rds/postgresql/pricing/)
- [ElastiCache pricing](https://aws.amazon.com/elasticache/pricing/)
- [Amazon MSK pricing](https://aws.amazon.com/msk/pricing/)
- [Application Load Balancer pricing](https://aws.amazon.com/elasticloadbalancing/pricing/)
- [NAT Gateway pricing](https://aws.amazon.com/vpc/pricing/)
- [S3 pricing](https://aws.amazon.com/s3/pricing/)
- [CloudFront pricing](https://aws.amazon.com/cloudfront/pricing/)
- [Route 53 pricing](https://aws.amazon.com/route53/pricing/)
- [Amazon ECR pricing](https://aws.amazon.com/ecr/pricing/)
- [CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/)
- [Secrets Manager pricing](https://aws.amazon.com/secrets-manager/pricing/)
- [AWS Free Tier](https://aws.amazon.com/free/)
- [AWS Pricing Calculator](https://calculator.aws/)

Nếu dùng MongoDB:

- [MongoDB Atlas AWS pricing](https://www.mongodb.com/pricing)
- [Amazon DocumentDB pricing](https://aws.amazon.com/documentdb/pricing/)

---

## 7. Ví dụ bill phỏng đoán

Giả sử mức production nhỏ, `ap-southeast-1`, traffic vừa, không dùng MSK:

| Mục | USD/tháng |
|---|---:|
| ECS Fargate | 55 |
| RDS PostgreSQL `db.t4g.small` | 55 |
| ElastiCache `cache.t4g.micro` | 20 |
| ALB | 25 |
| NAT Gateway | 45 |
| S3 + CloudFront | 15 |
| MongoDB Atlas nhỏ | 50 |
| Kafka container trên EC2 | 25 |
| CloudWatch + ECR + Secrets | 20 |
| Dự phòng dữ liệu/traffic | 40 |
| **Tổng ước tính** | **~350 USD/tháng** |

Quy đổi theo tỷ giá ngân hàng, ví dụ 25.000 VND/USD thì khoảng **8.750.000 VND/tháng**. Tỷ giá thực tế có thể thay đổi.

---

## 8. Danh sách mua trước khi deploy lên AWS

- [ ] Tài khoản AWS và IAM Identity Center.
- [ ] MFA cho root và tài khoản admin.
- [ ] AWS Budgets, cost alert.
- [ ] Domain.
- [ ] ACM certificate.
- [ ] VPC, public/private subnet, NAT hoặc cost alternative.
- [ ] Security group.
- [ ] ECR repositories.
- [ ] ECS cluster hoặc EC2.
- [ ] RDS PostgreSQL.
- [ ] ElastiCache Redis.
- [ ] MongoDB Atlas hoặc DocumentDB.
- [ ] S3 bucket và CloudFront.
- [ ] ALB.
- [ ] Secrets Manager hoặc SSM.
- [ ] Route 53 hoặc DNS provider.
- [ ] CloudWatch log group.
- [ ] Backup và snapshot policy.
- [ ] Kafka/MSK hoặc quyết định loại bỏ Kafka.
- [ ] LiveKit/Coturn nếu bật voice/video.
- [ ] Stripe, mail, Azure Speech hoặc dịch vụ ngoài AWS nếu dùng tính năng tương ứng.

Khi stack Docker vẫn còn phụ thuộc Keycloak, MQTT, Kafka, MongoDB, LiveKit và Coturn, giai đoạn đầu nên giữ Docker Compose trên EC2. Không nên tự động mua managed service cho toàn bộ stack trước khi đo tải và xác nhận nhu cầu.

---

## 9. Phương án tương đương trên Azure

### 9.1. Bản đồ dịch vụ AWS ↔ Azure

| Nhu cầu trong project | AWS | Azure | Lưu ý |
|---|---|---|---|
| Next.js và NestJS containers | ECS Fargate | **Azure Container Apps (ACA)** | ACA phù hợp HTTP/API và có thể scale-to-zero; ứng dụng luôn cần replica sẽ phát sinh phí khi idle. |
| VM chạy Docker Compose | EC2 | **Azure Virtual Machines** | Cách chuyển ít thay đổi nhất, nhưng tự quản lý cập nhật OS, Docker, backup và HA. |
| PostgreSQL | RDS PostgreSQL | **Azure Database for PostgreSQL Flexible Server** | Cùng dùng PostgreSQL; kiểm tra version, extension, network và collation khi migrate. |
| Redis | ElastiCache | **Azure Managed Redis** | Dịch vụ managed; nếu ngân sách rất thấp có thể tạm chạy Redis container trên VM. |
| Kafka | Amazon MSK | **Azure Event Hubs for Apache Kafka** | Có Kafka-compatible endpoint nhưng không đồng nghĩa thay thế hoàn toàn Kafka; xác nhận API, retention, partitions và consumer behavior trước khi chuyển. |
| MongoDB audit | Atlas / DocumentDB | **MongoDB Atlas trên Azure** hoặc **Azure Cosmos DB for MongoDB** | Atlas giảm thay đổi ứng dụng; Cosmos DB có khác biệt API/tính năng, phải kiểm tra tương thích. |
| Ảnh, file | S3 | **Azure Blob Storage** | Có thể dùng SAS URL tương tự presigned URL; giữ private access và phát file qua CDN/front door. |
| CDN và HTTPS | CloudFront + ACM | **Azure Front Door** + managed TLS | Front Door có phí nền và theo request/traffic; không cộng trùng nếu dùng thêm gateway mà không cần thiết. |
| Load balancer / ingress | ALB | **ACA ingress**, Application Gateway hoặc Front Door | Chọn một đường ingress phù hợp; tránh đặt nhiều gateway chồng nhau khi chưa cần. |
| Container registry | ECR | **Azure Container Registry (ACR)** | Chọn tier theo dung lượng và throughput cần thiết. |
| Secret/config | Secrets Manager / SSM | **Azure Key Vault** / App Configuration | ACA có thể tham chiếu Key Vault; ưu tiên managed identity, không nhét secret vào image. |
| Log, metric, trace | CloudWatch / X-Ray | **Azure Monitor / Application Insights** | Chi phí ingestion và retention log phụ thuộc GB dữ liệu. |
| DNS | Route 53 | **Azure DNS** hoặc DNS provider hiện tại | Có thể giữ Cloudflare nếu đã dùng; DNS không bắt buộc phải cùng cloud. |
| Keycloak / login | Cognito hoặc Keycloak | **Giữ Keycloak** hoặc Microsoft Entra External ID | Thay Keycloak bằng Entra là thay đổi identity/OIDC, cần kiểm tra realm, client, claim và flow đăng nhập. |
| LiveKit/Coturn | EC2 + NLB | **Azure VM** hoặc dịch vụ LiveKit managed | Video/voice dùng UDP và bandwidth đáng kể; thiết kế network riêng, không coi như HTTP container thông thường. |

### 9.2. Kiến trúc Azure phù hợp với repo

```text
Azure DNS
  │
  ▼
Azure Front Door ───── Blob Storage (ảnh, media)
  │
  ▼
Azure Container Apps ingress
  ├── Container App: Next.js
  ├── Container App: API Gateway
  ├── Container App: content/exam/chat/payment services
  └── Container App: Keycloak (nếu tiếp tục dùng)
           │
           ├── PostgreSQL Flexible Server
           ├── Azure Managed Redis
           ├── MongoDB Atlas (Azure region)
           ├── Event Hubs Kafka endpoint hoặc Kafka trên VM
           └── Key Vault + Azure Monitor / Application Insights

Azure VM riêng: LiveKit + Coturn (nếu cần voice/video qua UDP)
ACR: lưu container images
```

ACA là lựa chọn phù hợp để bắt đầu với các HTTP/gRPC services, nhưng trước khi đưa toàn bộ Compose services lên đó cần xác nhận:

- gRPC ingress và service-to-service discovery;
- WebSocket/Socket.IO connections và timeout;
- MQTT listener/protocol;
- persistent volumes nếu service cần state;
- minimum replicas; scale-to-zero có thể gây cold start;
- LiveKit/Coturn cần UDP ports, nên thường bố trí trên VM hoặc nhà cung cấp chuyên dụng.

Không cần chuyển mọi dịch vụ sang managed service cùng lúc. Giữ Kafka, MongoDB hoặc Redis trên VM/containers lúc đầu có thể rẻ hơn; chỉ đổi khi lợi ích vận hành đáng với chi phí.

### 9.3. Ngân sách tham khảo trên Azure

Ước tính USD/tháng, vùng `Southeast Asia`, chạy 730 giờ/tháng, traffic thấp đến vừa, chưa gồm thuế. Các con số là **khoảng lập ngân sách**, không phải giá SKU đã chốt.

| Mức | Mô hình | Ước tính/tháng |
|---|---|---:|
| **A — Demo / người dùng thử** | Một Azure VM chạy Docker Compose; PostgreSQL Flexible Server nhỏ; Redis, Kafka và MongoDB chạy container hoặc dùng Atlas; Blob Storage; log cơ bản; không Front Door/Application Gateway | **~70–180 USD** |
| **B — Production nhỏ** | 4–6 Container Apps; PostgreSQL Flexible Server; Managed Redis; Atlas; Kafka trên VM hoặc Event Hubs; ACR, Key Vault, Monitor; ingress/CDN phù hợp | **~200–600 USD** |
| **C — HA / tăng trưởng** | Container Apps nhiều replica/AZ; PostgreSQL HA; Redis replication; Event Hubs tier phù hợp; Front Door; MongoDB HA; LiveKit/Coturn riêng; log, backup và traffic cao hơn | **~900–3.500+ USD** |

Các khoảng trên không đảm bảo rằng Azure luôn rẻ hơn AWS. Giá bị chi phối nhiều bởi:

- replica chạy liên tục hay scale về zero;
- tier và dung lượng PostgreSQL/Redis;
- mức HA/zone redundancy;
- Event Hubs throughput hoặc Kafka broker;
- lưu lượng video, outbound data và CDN;
- log ingestion/retention;
- NAT, private networking, gateway và backup.

ACA Consumption tính theo tài nguyên replica đang dùng; ứng dụng scale về zero không tính usage compute trong thời gian zero, nhưng database, registry, log, storage và các tài nguyên nền khác vẫn có thể tính phí. API cần luôn sẵn sàng có thể phải giữ replica tối thiểu, nên không nên lấy “scale-to-zero” làm giả định cho toàn bộ bill.

Ví dụ budget để bắt đầu: **Azure VM + PostgreSQL Flexible Server + Blob Storage + Atlas nhỏ**, còn Redis/Kafka/MongoDB audit chạy container trên VM; dự phòng **~100–180 USD/tháng**. Khi tách service sang ACA và chuyển Redis sang managed, lập lại dự toán riêng thay vì cộng theo con số này.

### 9.4. So sánh nhanh AWS và Azure

| Chủ đề | AWS | Azure |
|---|---|---|
| Cách bắt đầu đơn giản | EC2 + Docker Compose, hoặc ECS Fargate | Azure VM + Docker Compose, hoặc ACA |
| Scale về zero | Không phải mô hình mặc định của ECS/Fargate services | ACA Consumption hỗ trợ scale-to-zero khi cấu hình phù hợp |
| Kubernetes | EKS | AKS |
| PostgreSQL managed | RDS PostgreSQL | PostgreSQL Flexible Server |
| Redis managed | ElastiCache | Azure Managed Redis |
| Kafka managed | MSK | Event Hubs Kafka endpoint; khác biệt tính năng cần kiểm tra |
| Điểm dễ tăng bill | NAT Gateway, MSK, Multi-AZ, logs, egress | Managed Redis, PostgreSQL HA, gateway, logs, egress |
| Phù hợp khi | Đã có AWS, cần lựa chọn dịch vụ rộng | Đang dùng Microsoft identity/tooling hoặc muốn ACA/Foundry/Azure Speech |

Nếu chưa có cloud commitment hay đội ngũ quen nền tảng nào, làm **proof of concept trên Azure VM hoặc ACA**, đo tài nguyên thật 2–4 tuần rồi mới chọn managed SKUs. Cùng một số USD/tháng không có nghĩa workload, HA, backup và bandwidth hai cloud ngang nhau.

### 9.5. Link giá và tài liệu Azure chính thức

- [Azure Pricing Calculator](https://azure.microsoft.com/pricing/calculator/)
- [Azure Container Apps pricing](https://azure.microsoft.com/pricing/details/container-apps/)
- [Azure Virtual Machines pricing](https://azure.microsoft.com/pricing/details/virtual-machines/linux/)
- [Azure Database for PostgreSQL Flexible Server pricing](https://azure.microsoft.com/pricing/details/postgresql/flexible-server/)
- [Azure Managed Redis pricing](https://azure.microsoft.com/pricing/details/managed-redis/)
- [Azure Event Hubs pricing](https://azure.microsoft.com/pricing/details/event-hubs/)
- [Azure Blob Storage pricing](https://azure.microsoft.com/pricing/details/storage/blobs/)
- [Azure Front Door pricing](https://azure.microsoft.com/pricing/details/frontdoor/)
- [Azure Container Registry pricing](https://azure.microsoft.com/pricing/details/container-registry/)
- [Azure Monitor pricing](https://azure.microsoft.com/pricing/details/monitor/)
- [Azure Key Vault pricing](https://azure.microsoft.com/pricing/details/key-vault/)
- [Azure Budgets and cost alerts](https://learn.microsoft.com/azure/cost-management-billing/costs/tutorial-acm-create-budgets)
- [Azure và AWS: service mapping chính thức](https://learn.microsoft.com/azure/architecture/aws-professional/)
- [Event Hubs Kafka compatibility](https://learn.microsoft.com/azure/event-hubs/azure-event-hubs-kafka-overview)
- [MongoDB Atlas pricing](https://www.mongodb.com/pricing)
