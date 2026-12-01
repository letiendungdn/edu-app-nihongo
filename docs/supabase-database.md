# Dùng PostgreSQL online với Supabase

Project đã tạo: [`edu-app-nihongo`](https://supabase.com/dashboard/project/ddmtiyxdvzyirnltuvii)
(region Singapore). Database mới đang trống; chỉ cấu trúc hiện tại của Prisma sẽ
được migrate, không khôi phục backup local hoặc dữ liệu tài khoản lên đây.

## 1. Lấy connection string an toàn

Trong Supabase Dashboard mở **Connect** và lấy chuỗi **Session pooler** (port
5432). Không dùng Transaction pooler (port 6543) cho Prisma migrations. Nếu cần,
đặt lại database password trong **Project Settings → Database** trước khi copy
connection string. URL phải giữ `sslmode=require`; URL-encode password nếu có ký
tự đặc biệt.

Không gửi chuỗi kết nối qua chat, không đưa vào source control, mobile app hoặc
web bundle. `DATABASE_URL` có quyền database; chỉ backend và Prisma CLI được dùng.

## 2. Migrate schema

Đặt cùng connection string vào `DATABASE_URL` trong file `.env` ở repo root.
Chạy từ root:

```bash
npm run prisma:generate
npm run migrate:deploy -w @edu/prisma-nihongo
```

Prisma quản lý bảng; các read model tiến độ học được quản lý riêng bằng Flyway.
Đặt các biến sau trong cùng file `.env`, dùng thông tin Session Pooler trong
Supabase Dashboard:

- `FLYWAY_URL`: JDBC URL dạng
  `jdbc:postgresql://<pooler-host>:5432/postgres?sslmode=require`
- `FLYWAY_USER`: username pooler, thường có dạng `postgres.<project-ref>`
- `FLYWAY_PASSWORD`: database password

Sau khi Prisma migrate thành công, áp dụng các read model:

```bash
docker compose run --rm --no-deps flyway
```

Kiểm tra migration:

```bash
npx prisma migrate status --schema packages/prisma-nihongo/schema.prisma
```

Migrations tạo bảng/index và một số cấu hình nội bộ mặc định; Flyway tạo các
view tiến độ và schema read model. Chúng không chuyển dữ liệu người dùng hoặc
dữ liệu trong backup. Các bảng nội dung sẽ trống cho đến khi chủ project chủ
động nạp nội dung đã được phép sử dụng.

## 3. Chạy backend Docker Compose với DB online

Đặt `DATABASE_URL` tương tự trong file `.env` ở repo root. Compose ưu tiên biến
này cho gateway và các service; nếu để trống thì vẫn dùng PostgreSQL local như
trước. Đặt `FLYWAY_URL`, `FLYWAY_USER` và `FLYWAY_PASSWORD` như trên để các
migration Flyway cũng kết nối tới Supabase. Khởi động các service cần thiết:

```bash
docker compose up -d --build api-gateway payment-service chat-service content-service exam-service
```

Các service vẫn cần Redis/Kafka/MQTT theo chức năng; PostgreSQL local có thể
đang chạy do Compose phụ thuộc healthcheck, nhưng các app service sẽ kết nối URL
Supabase khi `DATABASE_URL` được đặt.

Đối với chạy service trực tiếp ngoài Docker, đặt connection string vào
`services/.env` (file local, không commit) rồi chạy service như bình thường.

## Lưu ý dữ liệu và vận hành

- Database online thuộc region Singapore; latency và giới hạn kết nối phụ thuộc
  gói Supabase. Kiểm tra billing/usage trên dashboard.
- Dữ liệu tài khoản được tạo mới sau khi chuyển sẽ được lưu trên Supabase. Không
  chuyển dump cũ chứa email, password hash, token, thanh toán hoặc chat.
- Tạo backup riêng trước các thay đổi dữ liệu quan trọng; không commit file
  backup. Có thể restore vào database trống theo [hướng dẫn backup](../infra/backups/BACKUP.md).
- Supabase tự cung cấp Auth/Storage/Realtime nhưng ứng dụng hiện vẫn dùng API
  NestJS và PostgreSQL/Prisma; không cần đưa `anon` key vào app.
