# Học LocalStack từ số 0

> **Tóm tắt một câu:** LocalStack chạy một số API tương thích AWS trong Docker trên máy bạn, để bạn thử S3, Lambda và các dịch vụ khác mà không tạo tài nguyên AWS thật.

Tài liệu này dành cho người chưa biết LocalStack hoặc AWS. Bạn sẽ hiểu LocalStack là gì, tự khởi động nó, thử một bucket S3, rồi chạy bài thực hành S3 + Lambda có sẵn trong repo.

## Lộ trình nhanh

Nếu muốn bắt đầu ngay, chạy lần lượt từ thư mục gốc repo:

```bash
bash infra/aws-learn/run.sh up
bash infra/aws-learn/run.sh apply
bash infra/aws-learn/run.sh demo
```

Sau đó đọc mục 7 để hiểu các lệnh vừa chạy, rồi dọn tài nguyên theo mục 8.

## 1. LocalStack là gì?

Khi ứng dụng dùng AWS S3, nó gửi yêu cầu qua mạng đến API của S3 trên AWS. Muốn thử với AWS thật, bạn cần tài khoản, quyền truy cập và có thể phát sinh chi phí.

LocalStack là một chương trình chạy trong Docker, cung cấp các API mô phỏng một số dịch vụ AWS. Thay vì gửi yêu cầu đến AWS, AWS SDK, AWS CLI hoặc Terraform gửi yêu cầu đến LocalStack:

```text
Ứng dụng / AWS CLI / Terraform
              │
              │ yêu cầu theo giao thức AWS
              ▼
       LocalStack trong Docker
              │
              ├── S3 giả lập: bucket và file
              ├── Lambda giả lập: chạy hàm khi có sự kiện
              ├── IAM giả lập: vai trò và quyền
              └── CloudWatch giả lập: log
```

LocalStack **không phải** tài khoản AWS, không tạo máy chủ AWS thật, và không mô phỏng hoàn hảo mọi hành vi AWS. Đây là môi trường thực hành cục bộ.

Trong cấu hình học của repo, LocalStack bật các dịch vụ `s3`, `lambda`, `iam`, `sts`, `logs` và `cloudwatch`. Không nên mặc định rằng mọi dịch vụ AWS khác đều đã được bật.

### Các từ cần biết

| Từ | Nghĩa dễ hiểu |
|---|---|
| AWS | Dịch vụ đám mây của Amazon |
| API | Cách một chương trình yêu cầu chương trình khác làm việc |
| Endpoint | Địa chỉ mà chương trình gửi yêu cầu đến, giống địa chỉ máy chủ |
| AWS SDK | Thư viện để ứng dụng TypeScript/Java/Python gọi API AWS |
| AWS CLI | Công cụ dòng lệnh để gọi API AWS |
| `awslocal` | AWS CLI đã được cấu hình sẵn để gọi LocalStack |
| S3 | Dịch vụ lưu file dạng object; ví dụ ảnh, video, tài liệu |
| Bucket | Vùng chứa các object trong S3, gần giống một thư mục cấp cao nhất |
| Object / key | Một file trong bucket và đường dẫn định danh file đó |
| Lambda | Hàm được gọi khi có sự kiện, không cần tự chạy server liên tục |
| Event / notification | Thông báo rằng một việc vừa xảy ra; ví dụ S3 vừa nhận file mới |
| IAM role / policy | Danh tính của một dịch vụ và danh sách việc dịch vụ đó được phép làm |
| CloudWatch Logs | Nơi lưu log để xem Lambda chạy thành công hay gặp lỗi |
| Terraform | Công cụ khai báo tài nguyên cần tạo; ví dụ bucket, quyền và Lambda |
| `apply` / `destroy` | Tạo/cập nhật tài nguyên / xóa tài nguyên do Terraform quản lý |
| Compose profile | Nhóm service Docker được bật riêng, thay vì chạy trong mọi lần `docker compose up` |

## 2. LocalStack hoạt động như thế nào?

LocalStack chạy trong một container Docker. Trong repo này, container tên `edu-localstack` lắng nghe ở cổng `4566`.

Khi bạn chạy `awslocal s3 ls`, CLI gửi yêu cầu đến endpoint của LocalStack. LocalStack xử lý yêu cầu và trả kết quả giống dạng API AWS mà công cụ đang mong đợi.

| Ai gửi yêu cầu? | Địa chỉ dùng trong bài học | Lý do |
|---|---|---|
| Trình duyệt hoặc lệnh chạy trực tiếp trên máy | `http://localhost:4566` | Cổng LocalStack được mở trên máy |
| Container Terraform / Lambda trong Docker | `http://localstack:4566` | Container cần gọi nhau bằng tên trên mạng Docker |

`localhost` luôn chỉ vào **chính máy hoặc container đang chạy chương trình**. Vì vậy, bên trong container, `localhost:4566` không có nghĩa là container LocalStack khác. Script của repo đã xử lý địa chỉ mạng cho Terraform; chưa cần tự thay các địa chỉ này khi mới bắt đầu.

Một số giá trị LocalStack dùng trong bài học:

| Khái niệm | Giá trị / ý nghĩa |
|---|---|
| AWS account ID | `000000000000` — ID giả lập |
| AWS region | `ap-southeast-1` — vùng Singapore được chọn trong ví dụ |
| Access key | `test` — khóa giả, không phải khóa AWS thật |
| Endpoint | Cổng `4566` của LocalStack |

Tên bucket vẫn cần là duy nhất trong môi trường AWS thật. LocalStack làm việc cục bộ, nhưng bài Terraform dùng tên có account ID và region để bạn quen với cách đặt tên tài nguyên AWS.

## 3. LocalStack trong repo

Điều quan trọng là **LocalStack không phải S3 mặc định cho việc phát triển app hằng ngày**.

| Mục đích | Dịch vụ đang dùng | Cách bật |
|---|---|---|
| Chạy app local và upload file trong các luồng thường ngày | S3Mock, container `edu-s3`, có volume để giữ file | `docker compose up` như bình thường |
| Học cách AWS S3 kích hoạt Lambda, cấu hình IAM và CloudWatch bằng Terraform | LocalStack, container `edu-localstack` | `bash infra/aws-learn/run.sh up` |

LocalStack được đặt trong Compose profile `aws-learn`, nên lệnh `docker compose up` thông thường **không khởi động** nó. Cấu hình thật nằm trong [`docker-compose.yml`](../docker-compose.yml), còn script bài học là [`run.sh`](../infra/aws-learn/run.sh).

Luồng upload của app dùng S3Mock và được mô tả tại [media-storage.md](./media-storage.md). Bài thực hành LocalStack dùng bộ tài nguyên riêng trong [`infra/aws-learn/terraform/`](../infra/aws-learn/terraform/) và không tự chuyển app sang LocalStack.

Vì vậy:

- Muốn phát triển app và thử upload thông thường: dùng môi trường Docker Compose hiện tại, không cần bật LocalStack.
- Muốn học AWS serverless bằng LocalStack: làm các bước ở mục 7.
- Không đổi `AWS_ENDPOINT_URL` của app chỉ để làm theo bài này; cấu hình app có hai địa chỉ S3 khác nhau cho gateway và trình duyệt. Xem [`upload.service.ts`](../services/api-gateway/src/http/upload/upload.service.ts) và [media-storage.md](./media-storage.md) trước khi thử tích hợp riêng.

## 4. Cần chuẩn bị gì?

Bạn cần:

1. Docker Desktop (macOS/Windows) hoặc Docker Engine (Linux) đã cài và đang chạy.
2. Docker Compose v2.
3. Terminal Bash để chạy script của repo. macOS/Linux dùng Terminal; Windows có thể dùng WSL.
4. Kết nối Internet lần đầu để Docker tải image. Bài `demo` cũng cần Node.js để cài thư viện tạo ảnh.

Kiểm tra Docker:

```bash
docker version
docker compose version
```

Không cần tạo AWS account, không cần tạo access key AWS, và không cần cài Terraform trên máy. Script dùng container Terraform. Với bài thực hành, script sẽ cài dependency tạo ảnh nếu chưa có.

Các lệnh dưới đây giả định terminal đang ở thư mục gốc repo `edu-app-nihongo`.

## 5. Khởi động và kiểm tra LocalStack

### Bước 1: Khởi động

```bash
bash infra/aws-learn/run.sh up
```

Script sẽ kiểm tra cổng `4566`. Nếu LocalStack đã chạy trên cổng này, script sẽ dùng container đang chạy. Nếu chưa, script bật service `localstack` bằng Compose profile `aws-learn`, rồi đợi health check.

### Bước 2: Xem trạng thái

```bash
docker ps --filter name=edu-localstack
curl -fsS http://localhost:4566/_localstack/health
```

- `docker ps` cho biết container có đang chạy không.
- Đường dẫn `/_localstack/health` trả trạng thái các dịch vụ LocalStack; chờ tới khi dịch vụ cần dùng báo sẵn sàng.
- Nếu không kết nối được, xem log bằng `docker logs --tail 100 edu-localstack`.

Chạy LocalStack không tạo hóa đơn AWS, nhưng vẫn dùng CPU, RAM và dung lượng Docker trên máy.

### Bước 3: Tắt khi không dùng

```bash
bash infra/aws-learn/run.sh down
```

Lệnh này chỉ dừng LocalStack; nó **không** chạy Terraform để xóa các tài nguyên đã tạo. Xem mục 8 nếu muốn dọn cả bucket, Lambda, role và log group.

## 6. Thử S3 bằng tay

Các lệnh sau chạy AWS CLI đã có sẵn trong container LocalStack, nên bạn không cần cài AWS CLI trên máy:

```bash
# Xem các bucket hiện có
docker exec edu-localstack awslocal s3api list-buckets

# Tạo một bucket thử nghiệm
docker exec edu-localstack awslocal s3 mb s3://hello-localstack

# Liệt kê bucket
docker exec edu-localstack awslocal s3 ls

# Xóa bucket thử nghiệm
docker exec edu-localstack awslocal s3 rb s3://hello-localstack
```

Tên `hello-localstack` chỉ dùng cho bài thử nhỏ này. Lệnh xóa ở cuối xóa bucket thử nghiệm vừa tạo; nó không xóa các tài nguyên Terraform của bài học.

`awslocal` giống AWS CLI nhưng tự trỏ đến LocalStack và dùng thông tin đăng nhập giả. Nếu dùng AWS CLI cài trên máy thay vì `awslocal`, phải chỉ rõ endpoint, region và credentials giả. Với người mới, dùng `docker exec ... awslocal ...` để tránh nhầm lệnh sang AWS thật.

## 7. Bài thực hành trong repo: S3 gọi Lambda

Bài này cho thấy một luồng AWS hoàn chỉnh:

```text
Ảnh gốc được tải lên S3
          │
          │ sự kiện ObjectCreated
          ▼
       Lambda đọc ảnh gốc
          │
          ▼
Ảnh thu nhỏ được ghi lại vào S3
          │
          ▼
CloudWatch lưu log của Lambda
```

Terraform tạo bucket, IAM role và policy, Lambda, quyền cho phép S3 gọi Lambda, notification và log group. Chi tiết kiến trúc nằm trong [learn-aws-serverless.md](./learn-aws-serverless.md).

### Bước 1: Tạo tài nguyên giả lập

```bash
bash infra/aws-learn/run.sh apply
```

Lần đầu có thể mất thêm thời gian vì Docker tải image Terraform và script cài dependency tạo ảnh. Khi `target` mặc định là `localstack`, Terraform được cấu hình để gọi LocalStack bằng khóa giả; lệnh này không tạo tài nguyên trên AWS thật.

### Bước 2: Chạy thử upload

```bash
bash infra/aws-learn/run.sh demo
```

Script tạo ảnh mẫu trên máy, tải ảnh vào `uploads/` trong bucket và chờ Lambda tạo ảnh JPEG nhỏ hơn vào `thumbnails/`.

### Bước 3: Xem kết quả

Tên bucket trong cấu hình mặc định là `edu-app-uploads-000000000000-ap-southeast-1`:

```bash
docker exec edu-localstack awslocal s3 ls \
  s3://edu-app-uploads-000000000000-ap-southeast-1 --recursive

docker exec edu-localstack awslocal lambda list-functions \
  --query 'Functions[].FunctionName'

docker exec edu-localstack awslocal logs filter-log-events \
  --log-group-name /aws/lambda/edu-thumbnail \
  --query 'events[].message'
```

Bạn sẽ thấy cả object gốc trong `uploads/` và ảnh nhỏ trong `thumbnails/`. Lambda chỉ lắng nghe prefix `uploads/`; nếu lắng nghe mọi file, ảnh nhỏ mới ghi ra có thể kích hoạt Lambda lặp lại.

## 8. Dọn dẹp và dữ liệu

Khi kết thúc bài học, chạy:

```bash
# Xóa tài nguyên do Terraform quản lý trong LocalStack
bash infra/aws-learn/run.sh destroy

# Dừng container LocalStack
bash infra/aws-learn/run.sh down
```

Chạy `destroy` khi LocalStack còn đang chạy để Terraform kết nối và xóa tài nguyên. Sau đó mới `down`.

Compose hiện không gắn volume dữ liệu cho service LocalStack. Vì vậy không nên coi dữ liệu trong LocalStack là nơi lưu trữ bền vững; tạo lại tài nguyên bằng `apply` khi cần làm lại bài. File Terraform và code bài học vẫn còn trong repo.

LocalStack và toàn bộ nội dung trong bài này là môi trường thử nghiệm. Không lưu file quan trọng duy nhất ở đây.

## 9. An toàn và giới hạn

- Cấu hình Compose chỉ mở cổng LocalStack trên `127.0.0.1`, tức máy của bạn, không mở ra các máy khác trong mạng.
- Compose gắn `/var/run/docker.sock` để LocalStack tạo container thực thi Lambda. Docker socket trao cho container quyền điều khiển Docker trên máy; chỉ chạy cấu hình này trên máy dev đáng tin cậy, không đem nguyên cấu hình sang server dùng chung hay production.
- LocalStack giúp kiểm tra luồng phát triển, nhưng không chứng minh ứng dụng có IAM policy, CORS, giới hạn, độ bền dữ liệu và hành vi giống hệt AWS thật.
- AWS CLI thông thường có thể gọi AWS thật nếu không đặt endpoint. Khi học, dùng `awslocal` trong container hoặc kiểm tra kỹ lệnh trước khi chạy.
- Bài học mặc định đặt `target=localstack`. **Không đặt `TARGET=aws`** nếu chưa chủ động muốn tạo tài nguyên AWS thật, có quyền phù hợp và đã xem xét chi phí.

## 10. Lỗi thường gặp

| Triệu chứng | Nguyên nhân thường gặp | Cách kiểm tra / xử lý |
|---|---|---|
| `Cannot connect to the Docker daemon` | Docker chưa chạy | Mở Docker Desktop hoặc khởi động Docker Engine, rồi chạy lại `docker version` |
| `curl` báo không kết nối được cổng `4566` | LocalStack chưa sẵn sàng hoặc không chạy | Chạy `bash infra/aws-learn/run.sh up`, rồi xem `docker logs --tail 100 edu-localstack` |
| Cổng `4566` đã được một container khác dùng | Một LocalStack khác đang chạy | Xem `docker ps --filter publish=4566`. Script sẽ dùng container đang giữ cổng; kiểm tra đúng container trước khi tiếp tục |
| Terraform không kết nối được LocalStack | Container gọi sai hostname hoặc LocalStack chưa chạy | Chạy qua `run.sh`; trong mạng Docker dùng hostname container, không dùng `localhost` |
| `NoSuchBucket` khi chạy `demo` | Chưa tạo tài nguyên Terraform hoặc LocalStack vừa mất state | Đảm bảo LocalStack đang chạy và chạy lại `bash infra/aws-learn/run.sh apply` |
| Không thấy ảnh trong `thumbnails/` | Lambda lỗi, S3 notification chưa được tạo hoặc Docker socket không dùng được | Kiểm tra output của `demo`, log container và log group Lambda |
| Upload file trong app không vào LocalStack | App hiện dùng S3Mock cho luồng dev thông thường | Xem mục 3 và [media-storage.md](./media-storage.md); không phải LocalStack tự động thay backend upload của app |

## 11. Sau khi hiểu các bước trên

1. Đọc [learn-aws-serverless.md](./learn-aws-serverless.md) để hiểu từng tài nguyên Terraform và vì sao S3 gọi Lambda.
2. Đọc [learn-aws.md](./learn-aws.md) để học region, IAM, S3 và chi phí AWS thật.
3. Đọc [media-storage.md](./media-storage.md) để hiểu S3Mock đang phục vụ việc upload của app như thế nào.
4. Khi đã hiểu endpoint, thử dùng AWS SDK trong một ứng dụng nhỏ để tạo bucket và upload object vào LocalStack.

<!-- nav:start -->

---

## Đi tiếp

Bạn đang ở **7. Cloud** — bài 1/5.

- **Bài tiếp: [learn-aws.md](./learn-aws.md)** — AWS: S3 (đang dùng), ECS Fargate, RDS, SQS/SNS, IAM

Mục lục toàn bộ tài liệu: [docs/README.md](./README.md)

<!-- nav:end -->
