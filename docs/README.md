# Tài liệu EDU APP

Mọi tài liệu ở đây đều học trên **chính code và stack của project này**: ví dụ lấy từ file thật, output in ra là output thật.

Hai loại bài:

- **Bài "đọc code"**: hiểu một hệ thống thật đang chạy — microservice, Kafka, Kubernetes, 4 app mobile.
- **Bài "làm một tính năng từ đầu đến cuối"**: theo từng bước làm tính năng *Sổ từ của tôi* (bảng → API → web → app Expo → app Android) trong chính project này, kèm danh sách kiểm để áp vào tính năng hay project khác, và mục "khi bạn tự tạo project mới" ghi những gì khác ở phiên bản thư viện mới nhất.

## Bắt đầu từ đâu

- **Mới học lập trình** (chưa quen terminal, Git, JavaScript): bắt đầu ở nhóm 0, bài [learn-terminal.md](./learn-terminal.md).
- **Đã biết lập trình, mới vào project:** đọc lướt nhóm 0, bắt đầu thật sự ở [run-local.md](./run-local.md).
- **Muốn tự làm một sản phẩm (web, API, app mobile):** sau nhóm 0 và [run-local.md](./run-local.md), làm một tính năng trọn vẹn qua mọi phía:
  1. [learn-nestjs.md](./learn-nestjs.md) — làm API thực tế với Prisma, rồi hiểu sâu NestJS qua code project.
  2. [learn-react-build-app.md](./learn-react-build-app.md) — trang web: React Query, form zod, lọc trên URL, test.
  3. [learn-redux-state.md](./learn-redux-state.md) — quản lý state: Redux Toolkit, RTK Query, Saga, Zustand.
  4. [learn-react-native-build-app.md](./learn-react-native-build-app.md) — màn hình app Expo.
  5. [learn-android-build-app.md](./learn-android-build-app.md) — màn hình app Android (Kotlin, Compose, Hilt).
  6. [learn-react-native-native-code.md](./learn-react-native-native-code.md) — React Native CLI và code native Kotlin/Swift.

Đi theo nhóm 0 → 10 theo thứ tự. Mỗi bài mở đầu bằng **Mục tiêu**, **Cần biết trước** và **Thời gian**, kết thúc bằng **Tự kiểm tra**, **Bài tập** và mục **Đi tiếp** dẫn sang bài kế. Hết nhóm thì sang nhóm sau. Nhóm 11 → 14 là tài liệu tham khảo, đọc khi cần.

Cách học hiệu quả:

1. **Gõ lại** lệnh và code, đừng chỉ đọc. Lỗi tự gặp nhớ lâu hơn lỗi đọc được.
2. Làm phần **Tự kiểm tra** trước khi mở đáp án.
3. Bí quá 30 phút ở một lỗi: đọc bảng **Lỗi hay gặp** của bài, rồi hỏi người trong nhóm, kèm lệnh đã chạy và toàn bộ thông báo lỗi.

Người viết bài: theo [doc-template.md](./doc-template.md).

## Lộ trình chính

0. [Nền tảng](#0-nền-tảng) — Terminal, cài công cụ, Git, JavaScript/TypeScript, web và HTTP. Dành cho người mới học lập trình.
1. [Bắt đầu: chạy được project](#1-bắt-đầu-chạy-được-project) — Dựng stack trên máy, đăng nhập, kết nối DB, rồi xem lộ trình tổng.
2. [Kiến trúc hệ thống](#2-kiến-trúc-hệ-thống) — Hệ thống gồm những gì, request chạy ra sao, vì sao thiết kế như vậy.
3. [Backend (NestJS)](#3-backend-nestjs) — Gateway, message queue, cache và các pattern backend.
4. [Cơ sở dữ liệu](#4-cơ-sở-dữ-liệu) — Từ câu SQL đầu tiên đến thiết kế và đọc sơ đồ DB thật.
5. [Kiểm thử](#5-kiểm-thử) — Viết test, đọc test có sẵn, đo tải.
6. [DevOps và hạ tầng](#6-devops-và-hạ-tầng) — Đóng gói, định tuyến, triển khai, theo dõi và xử lý sự cố.
7. [Cloud](#7-cloud) — Đưa project lên cloud, giả lập cloud trên máy, Terraform, serverless.
8. [Frontend web và desktop](#8-frontend-web-và-desktop) — React, Next.js, webpack, các công cụ trên web, AI local và app desktop.
9. [Mobile](#9-mobile) — Các app mobile của project, từ nền tảng đến tính năng và bảo mật.
10. [Tích hợp: đăng nhập, mail, thanh toán](#10-tích-hợp-đăng-nhập-mail-thanh-toán) — Cài đặt và thực hành các dịch vụ bên ngoài.

## Tham khảo

- [Lộ trình theo framework mobile](#11-lộ-trình-theo-framework-mobile) — Lộ trình dài theo từng framework, dùng project làm ví dụ. Chọn framework mình theo.
- [Báo cáo phân tích thiết kế](#12-báo-cáo-phân-tích-thiết-kế) — Tài liệu kiểu đồ án: BFD/DFD/ERD, Use Case/UML.
- [Phỏng vấn](#13-phỏng-vấn) — Câu hỏi và đáp án phỏng vấn, trả lời bằng code của project.
- [Định hướng lên Senior](#14-định-hướng-lên-senior) — Ghi chú định hướng nghề nghiệp dựa trên project.

---

## 0. Nền tảng

Terminal, cài công cụ, Git, JavaScript/TypeScript, web và HTTP. Dành cho người mới học lập trình.

| # | Tài liệu | Nội dung |
|---|----------|----------|
| 1 | [learn-terminal.md](./learn-terminal.md) | Terminal: thư mục, đường dẫn, đọc một lệnh dài, biến môi trường |
| 2 | [setup-tools.md](./setup-tools.md) | Cài VS Code, Git, Node 22, Docker Desktop và tải code về |
| 3 | [learn-git.md](./learn-git.md) | Git: branch, commit, Pull Request, xử lý conflict, những gì không được commit |
| 4 | [learn-js-ts.md](./learn-js-ts.md) | JavaScript/TypeScript đủ để đọc code project: hàm, mảng, object, async/await, kiểu |
| 5 | [learn-web-http.md](./learn-web-http.md) | Web và HTTP: URL, request/response, status code, gọi API bằng curl, token đăng nhập |

---

## 1. Bắt đầu: chạy được project

Dựng stack trên máy, đăng nhập, kết nối DB, rồi xem lộ trình tổng.

| # | Tài liệu | Nội dung |
|---|----------|----------|
| 1 | [run-local.md](./run-local.md) | Chạy EDU APP Nihongo trên máy từng bước |
| 2 | [learn-docker.md](./learn-docker.md) | Docker qua EDU APP: chạy stack, đọc compose và Dockerfile, mạng, dữ liệu, gỡ lỗi |
| 3 | [accounts.md](./accounts.md) | Tài khoản dev đang dùng |
| 4 | [dev-tools-connect.md](./dev-tools-connect.md) | Kết nối DB, Redis, Mongo, Kafka từ máy host |
| 5 | [learn-edu-app.md](./learn-edu-app.md) | Lộ trình 10 tuần học cả project |

---

## 2. Kiến trúc hệ thống

Hệ thống gồm những gì, request chạy ra sao, vì sao thiết kế như vậy.

| # | Tài liệu | Nội dung |
|---|----------|----------|
| 1 | [system-design.md](./system-design.md) | Kiến trúc tổng thể, các service, route map |
| 2 | [learn-microservices.md](./learn-microservices.md) | Microservice là gì, vì sao project tách service, cái giá phải trả và chỗ còn thiếu |
| 3 | [core-flows.md](./core-flows.md) | Luồng từng tính năng: đăng nhập, thanh toán, video call, livestream, chat, SRS, thi thử, dự đoán đề, phát âm… |
| 4 | [microservices-communication.md](./microservices-communication.md) | Các service nói chuyện với nhau bằng gì, vì sao |
| 5 | [media-storage.md](./media-storage.md) | Ảnh và file media lưu ở đâu: repo, S3, DB, thư mục gắn container |
| 6 | [learn-system-design.md](./learn-system-design.md) | Tư duy system design qua các quyết định của project |
| 7 | [learn-adr-design-docs.md](./learn-adr-design-docs.md) | Viết ADR và design doc (ví dụ: thư mục adr/) |

Quyết định kiến trúc đã ghi lại (ADR): [adr/](./adr/) — ví dụ [0006 Transactional outbox](./adr/0006-transactional-outbox-exam-events.md). SQL tham khảo: [sql/chat-schema.sql](./sql/chat-schema.sql).

---

## 3. Backend (NestJS)

Gateway, message queue, cache và các pattern backend.

| # | Tài liệu | Nội dung |
|---|----------|----------|
| 1 | [learn-nestjs.md](./learn-nestjs.md) | Làm một tính năng backend trọn vẹn (Sổ từ của tôi), rồi tìm hiểu pipeline, guard, interceptor, DI và các mẫu NestJS qua code project |
| 2 | [learn-rxjs.md](./learn-rxjs.md) | RxJS từ Observable, operator, cancellation đến luồng chat thật |
| 3 | [redis.md](./redis.md) | Redis dùng vào việc gì trong project |
| 4 | [mongodb.md](./mongodb.md) | MongoDB chỉ dùng cho audit log |
| 5 | [learn-kafka.md](./learn-kafka.md) | Kafka: vì sao dùng, producer/consumer |
| 6 | [learn-mqtt-flyway-ddd.md](./learn-mqtt-flyway-ddd.md) | MQTT, Flyway, view và DDD; phần RxJS dựa trên bài riêng |
| 7 | [learn-reliability-patterns.md](./learn-reliability-patterns.md) | Outbox, timeout, retry, consumer idempotent, circuit breaker |
| 8 | [learn-stripe-idempotency.md](./learn-stripe-idempotency.md) | Thanh toán Stripe không trừ tiền hai lần |
| 9 | [learn-security-backend.md](./learn-security-backend.md) | Bảo mật API theo OWASP API Top 10 |

---

## 4. Cơ sở dữ liệu

Từ câu SQL đầu tiên đến thiết kế và đọc sơ đồ DB thật.

| # | Tài liệu | Nội dung |
|---|----------|----------|
| 1 | [learn-sql.md](./learn-sql.md) | SQL trên DB thật: SELECT → JOIN → CTE → window → UPSERT → JSONB |
| 2 | [learn-postgres.md](./learn-postgres.md) | Query plan, index, tối ưu truy vấn |
| 3 | [learn-pgadmin.md](./learn-pgadmin.md) | Dùng pgAdmin với DB của project |
| 4 | [learn-db-design.md](./learn-db-design.md) | Thiết kế CSDL: yêu cầu → ERD → chuẩn hoá → ràng buộc → index → migration |
| 5 | [db-design.md](./db-design.md) | Thiết kế DB Nihongo: bảng, quan hệ, quyết định |
| 6 | [db-erd.md](./db-erd.md) | Sơ đồ ER của DB nihongo |

---

## 5. Kiểm thử

Viết test, đọc test có sẵn, đo tải.

| # | Tài liệu | Nội dung |
|---|----------|----------|
| 1 | [learn-testing.md](./learn-testing.md) | Phân loại test, unit và integration test trên code thật |
| 2 | [learn-jest.md](./learn-jest.md) | Jest qua các test thật của repo |
| 3 | [learn-performance-k6.md](./learn-performance-k6.md) | Load test bằng k6, đọc kết quả |

---

## 6. DevOps và hạ tầng

Đóng gói, định tuyến, triển khai, theo dõi và xử lý sự cố.

| # | Tài liệu | Nội dung |
|---|----------|----------|
| 1 | [learn-devops-roadmap.md](./learn-devops-roadmap.md) | Lộ trình 16 tuần: nối các bài DevOps thành đường đi có thứ tự (Docker đã học ở nhóm 1: [learn-docker.md](./learn-docker.md)) |
| 2 | [learn-nginx.md](./learn-nginx.md) | Nginx: reverse proxy cổng 8080, HTTPS, triển khai |
| 3 | [learn-infra.md](./learn-infra.md) | Thư mục infra/, cổng, healthcheck và các sự cố thật |
| 4 | [learn-kubernetes.md](./learn-kubernetes.md) | Kubernetes qua infra/k8s + Helm: probe, HPA, rolling update |
| 5 | [learn-release-cicd.md](./learn-release-cicd.md) | CI/CD: migrate khi deploy, canary, feature flag, rollback |
| 6 | [learn-observability.md](./learn-observability.md) | Log, metric, trace với Prometheus, Grafana, Jaeger |
| 7 | [learn-incident-postmortem.md](./learn-incident-postmortem.md) | Xử lý sự cố, runbook, postmortem (có postmortem thật) |
| 8 | [learn-devsecops.md](./learn-devsecops.md) | DevSecOps: quét bí mật, thư viện, image, hạ tầng — có kết quả quét thật |

---

## 7. Cloud

Đưa project lên cloud, giả lập cloud trên máy.

| # | Tài liệu | Nội dung |
|---|----------|----------|
| 1 | [learn-localstack.md](./learn-localstack.md) | Giả lập AWS trên máy bằng LocalStack |
| 2 | [learn-aws.md](./learn-aws.md) | AWS: S3 (đang dùng), ECS Fargate, RDS, SQS/SNS, IAM |
| 3 | [learn-terraform.md](./learn-terraform.md) | Terraform: plan/apply, state, phụ thuộc, drift — học trên bộ S3 + Lambda chạy thật |
| 4 | [learn-aws-serverless.md](./learn-aws-serverless.md) | Thực hành serverless: S3 + Lambda + IAM bằng Terraform, chạy trên LocalStack hoặc AWS |
| 5 | [aws-deployment-cost.md](./aws-deployment-cost.md) | So sánh AWS/Azure: kiến trúc, service mapping, ngân sách và link bảng giá |
| 6 | [learn-google-cloud.md](./learn-google-cloud.md) | Google Cloud: Cloud Run, Cloud SQL, GCS, Pub/Sub, GKE |

---

## 8. Frontend web và desktop

Next.js, các công cụ trên web, AI local và app desktop.

| # | Tài liệu | Nội dung |
|---|----------|----------|
| 1 | [learn-react.md](./learn-react.md) | React qua web Nihongo: component, state, effect, custom hook, React Query, test |
| 2 | [learn-react-build-app.md](./learn-react-build-app.md) | Làm một trang web trọn vẹn (Sổ từ của tôi): React Query, form zod, lọc trên URL, xóa lạc quan, test, chạy trên Chrome |
| 3 | [learn-redux-state.md](./learn-redux-state.md) | Quản lý state: Redux Toolkit (trang ôn sổ từ), selector, Thunk, RTK Query, Saga, Zustand, Context — chọn cái nào khi nào |
| 4 | [roadmap-reactjs.md](./roadmap-reactjs.md) | Lộ trình dài React + Next.js qua apps/nihongo-web |
| 5 | [learn-webpack.md](./learn-webpack.md) | Webpack qua bản build của web: chia chunk, đo và giảm dung lượng |
| 6 | [canvas-tools.md](./canvas-tools.md) | Luyện viết kanji, bảng trắng, worksheet, flashcard editor trên web |
| 7 | [learn-ollama-local.md](./learn-ollama-local.md) | Chạy AI local bằng Ollama |
| 8 | [learn-electron.md](./learn-electron.md) | Electron: app desktop Nihongo |

---

## 9. Mobile

Các app mobile của project, từ nền tảng đến tính năng và bảo mật.

| # | Tài liệu | Nội dung |
|---|----------|----------|
| 1 | [mobile-tech-stacks.md](./mobile-tech-stacks.md) | Tech stack từng app mobile |
| 2 | [run-mobile.md](./run-mobile.md) | Chạy các app mobile |
| 3 | [learn-android-kotlin.md](./learn-android-kotlin.md) | Android 1/4: Kotlin, coroutine/Flow, Compose. Có lộ trình 9 tuần cho cả 4 bài Android |
| 4 | [learn-android-architecture.md](./learn-android-architecture.md) | Android 2/4: kiến trúc, Room, offline, mạng, Hilt, native, test, 14 lỗi đã sửa |
| 5 | [learn-android-fundamentals.md](./learn-android-fundamentals.md) | Android 3/4: hệ điều hành chạy app thế nào: tiến trình, vòng đời, chạy nền, quyền, bảo mật |
| 6 | [learn-android-features.md](./learn-android-features.md) | Android 4/4: nhật ký làm 9 tính năng và 5 lỗi chỉ lộ ra khi chạy thật |
| 7 | [learn-android-framework.md](./learn-android-framework.md) | Android nâng cao: khởi động, system service, Binder, lab AIDL trong app, SELinux, HAL, Android Automotive |
| 8 | [learn-android-automotive.md](./learn-android-automotive.md) | Học Android Automotive: AAOS, VHAL, CarService, HAL, Binder, lifecycle xe, lab mock và phỏng vấn |
| 9 | [learn-android-build-app.md](./learn-android-build-app.md) | Làm một màn hình Android trọn vẹn (Sổ từ của tôi): Retrofit, Hilt, ViewModel, Compose, test MockWebServer, chạy trên máy ảo |
| 10 | [learn-swift-ios.md](./learn-swift-ios.md) | Swift/SwiftUI qua nihongo-ios |
| 11 | [learn-flutter.md](./learn-flutter.md) | Lộ trình 8 tuần học Flutter từ code thật của nihongo_flutter |
| 12 | [learn-react-native.md](./learn-react-native.md) | React Native qua nihongo-mobile: màn hình, điều hướng, SQLite offline, test |
| 13 | [learn-react-native-build-app.md](./learn-react-native-build-app.md) | Làm một màn hình Expo trọn vẹn (Sổ từ của tôi): gọi API qua axios, đăng nhập, danh sách, form, test, chạy trên máy ảo |
| 14 | [learn-react-native-native-code.md](./learn-react-native-native-code.md) | React Native CLI + code native: tự viết Turbo Module bằng Kotlin và Swift, chạy thật trên Android/iOS |
| 15 | [learn-ml-mobile.md](./learn-ml-mobile.md) | Machine learning trong app mobile: on-device, LLM, SRS thông minh |
| 16 | [security-owasp-mobile.md](./security-owasp-mobile.md) | Bảo mật mobile theo OWASP |
| 17 | [mobile-qa.md](./mobile-qa.md) | Hỏi đáp mobile: lưu ảnh, tràn cache, kéo xuống tải tiếp |

---

## 10. Tích hợp: đăng nhập, mail, thanh toán

Cài đặt và thực hành các dịch vụ bên ngoài.

| # | Tài liệu | Nội dung |
|---|----------|----------|
| 1 | [keycloak-setup.md](./keycloak-setup.md) | Cài Keycloak (local/Docker) |
| 2 | [keycloak-lab-30m.md](./keycloak-lab-30m.md) | Lab Keycloak 30 phút |
| 3 | [keycloak-lab-refresh-roles.md](./keycloak-lab-refresh-roles.md) | Lab refresh token, logout, roles |
| 4 | [google-oauth-setup.md](./google-oauth-setup.md) | Đăng nhập bằng Google |
| 5 | [brevo-mail.md](./brevo-mail.md) | Gửi mail qua Brevo |
| 6 | [payment-wallets.md](./payment-wallets.md) | Apple Pay / Google Pay: cách hoạt động |
| 7 | [payment-checklist.md](./payment-checklist.md) | Việc cần làm để thanh toán chạy được |

---

<!-- nav:reference-from 11 -->

## 11. Lộ trình theo framework mobile

Lộ trình dài theo từng framework, dùng project làm ví dụ. Chọn framework mình theo.

| Tài liệu | Nội dung |
|----------|----------|
| [roadmap-android.md](./roadmap-android.md) | Android (Kotlin + Jetpack) |
| [roadmap-swift.md](./roadmap-swift.md) | Swift / iOS |
| [roadmap-flutter.md](./roadmap-flutter.md) | Flutter |
| [roadmap-react-native.md](./roadmap-react-native.md) | React Native |

---

## 12. Báo cáo phân tích thiết kế

Tài liệu kiểu đồ án: BFD/DFD/ERD, Use Case/UML.

| Tài liệu | Nội dung |
|----------|----------|
| [analysis-design.md](./analysis-design.md) | Sơ đồ phân tích và thiết kế |
| [bao-cao-phan-tich-thiet-ke.md](./bao-cao-phan-tich-thiet-ke.md) | Báo cáo đầy đủ (hướng cấu trúc + hướng đối tượng) |

---

## 13. Phỏng vấn

Câu hỏi và đáp án phỏng vấn, trả lời bằng code của project.

| Tài liệu | Nội dung |
|----------|----------|
| [interview-questions.md](./interview-questions.md) | Bộ câu hỏi Senior chung |
| [interview-nestjs-mqtt-db.md](./interview-nestjs-mqtt-db.md) | Backend NestJS, MQTT, DB |
| [interview-devops.md](./interview-devops.md) | DevOps: Kubernetes (probe, rolling update, HPA, securityContext), pipeline CI/CD và deploy thật, monitoring — 19 câu |
| [interview-docker.md](./interview-docker.md) | Docker: 25 câu từ Junior tới Senior, đáp án bằng compose/Dockerfile của project (có sự cố `.env` trong image) |
| [interview-web.md](./interview-web.md) | Web: React, Next.js, JavaScript/TypeScript, HTTP, webpack — 25 câu, đáp án theo code nihongo-web |
| [interview-infra-cloud.md](./interview-infra-cloud.md) | Hạ tầng và cloud: nginx, Terraform, AWS/LocalStack/serverless, GCP, k6, xử lý sự cố |
| [interview-backend-security.md](./interview-backend-security.md) | Bảo mật API (OWASP), thanh toán chống trùng, outbox, timeout, retry, circuit breaker |
| [interview-backend-android-rn-swift.md](./interview-backend-android-rn-swift.md) | Backend, Android, React Native, Swift |
| [interview-mobile.md](./interview-mobile.md) | Senior Mobile |
| [interview-android.md](./interview-android.md) | Android: câu hỏi theo code nihongo-android, gồm cả Framework, Binder, Automotive |
| [interview-java-dsa.md](./interview-java-dsa.md) | Java, OOP và 10 bài thuật toán gắn với app (lời giải Java đã chạy), kế hoạch luyện bài test lập trình |
| [interview-react-native-senior.md](./interview-react-native-senior.md) | Senior React Native |

---

## 14. Định hướng lên Senior

Ghi chú định hướng nghề nghiệp dựa trên project.

| Tài liệu | Nội dung |
|----------|----------|
| [senior-roadmap.md](./senior-roadmap.md) | Lộ trình lên Senior (backend, system design) |
| [notes-senior-study.md](./notes-senior-study.md) | Ghi chú cá nhân: học gì để lên Senior |
| [learn-mobile-senior.md](./learn-mobile-senior.md) | Checklist kỹ năng Senior Mobile |
