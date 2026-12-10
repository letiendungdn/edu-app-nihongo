# Tính năng học tập với ML

Muốn học theo từng tuần và thực hành trên dự án này? Xem [lộ trình học Machine Learning](./ml-learning-roadmap.md).

## Các tính năng

- **Xếp hạng thẻ SRS thích ứng:** Lịch SM-2 hiện tại vẫn quyết định thẻ nào đến hạn. Mô hình hồi quy logistic có phiên bản ước tính nguy cơ quên và sắp xếp các thẻ đến hạn; giao diện hiển thị mức nguy cơ cùng lý do ngắn.
- **Chuyển sang lịch SM-2 khi ML lỗi:** Nếu dịch vụ xếp hạng ML không hoạt động, trang SRS báo rõ tình trạng và dùng thứ tự thẻ SM-2 hiện có.
- **Luyện phát âm:** Mô hình tiếng Nhật `faster-whisper` tự host chuyển bản ghi ngắn thành văn bản. Giao diện hiển thị phần trăm khớp và tô ký tự thiếu, thừa hoặc khác với câu mẫu; hiragana và katakana được quy về cùng cách đọc khi so sánh. Ghi âm tự dừng sau 1,2 giây im lặng sau khi phát hiện tiếng nói; thẻ chỉ một âm có thể quá ngắn để Whisper nhận dạng. Đây không phải điểm âm vị, giọng vùng miền hay cao độ.
- **Huấn luyện có thể tái lập:** Dữ liệu tổng hợp được tạo với seed cố định theo chuỗi sự kiện. Đánh giá dùng 20% mẫu cuối (dữ liệu thật được sắp theo thời gian) và ghi ROC-AUC, accuracy, precision, recall cùng Brier score cạnh tệp mô hình.
- **Sự kiện ôn tập có đồng ý rõ ràng:** Chỉ ghi dữ liệu huấn luyện sau khi người học chủ động bật quyền. Sự kiện giữ mã tài khoản để có thể xóa khi rút lại quyền; tên và email không nằm trong ma trận đặc trưng. Tắt quyền sẽ xóa các sự kiện đã thu thập của tài khoản đó. Không thu thập âm thanh cho tập dữ liệu này.

## Chạy trong môi trường phát triển

Khởi động ứng dụng như thường lệ bằng Docker Compose. API ML chỉ truy cập được trong mạng Compose, không mở cổng ra máy chủ. Khi build image, hệ thống huấn luyện mô hình nền bằng dữ liệu tổng hợp. Trọng số Whisper tiếng Nhật được tải vào volume `ml_model_cache` khi đánh giá phát âm lần đầu.

Token nội bộ mặc định chỉ dành cho phát triển. Hãy đặt `ML_SERVICE_TOKEN` trong `.env` ở môi trường không phải máy cá nhân; API gateway và dịch vụ ML phải dùng cùng một giá trị.

Áp dụng migration Prisma trước khi khởi động API đã cập nhật:

```sh
DATABASE_URL='postgresql://nihongo:<password>@localhost:5433/nihongo' \
  npm run migrate:deploy -w @edu/prisma-nihongo
```

## Huấn luyện bằng dữ liệu đã được đồng ý sử dụng

Người học cần bật quyền tại trang SRS trước khi các lượt ôn tiếp theo được ghi nhận. Lệnh huấn luyện chỉ truy vấn sự kiện thuộc tài khoản hiện vẫn có `MlConsent.enabled = true`. Lệnh sẽ từ chối chạy nếu có dưới 200 lượt ôn hoặc dưới 5 người học đã đồng ý. Mã tài khoản không được đưa vào ma trận đặc trưng và dữ liệu sự kiện thô không được xuất ra tệp.

```sh
docker compose run --rm \
  -e DATABASE_URL='postgresql://nihongo:<password>@postgres-nihongo:5432/nihongo' \
  ml-service \
  python -m app.train --source consented-db --output /app/models/srs-model.joblib
docker compose restart ml-service
```

Volume lưu mô hình được giữ nguyên qua các lần khởi động lại. Trước khi phát hành lên production, hãy xem xét các chỉ số và số lượng mẫu; không đưa mô hình huấn luyện bằng dữ liệu người học lên registry công khai. Nếu người học rút lại quyền sau khi mô hình đã được huấn luyện, cần huấn luyện lại mà không dùng các sự kiện đó rồi thay mô hình, vì xóa hàng dữ liệu khỏi cơ sở dữ liệu không thể loại bỏ ảnh hưởng của chúng khỏi mô hình đã có.

## Quyền riêng tư và giới hạn của tính năng phát âm

Âm thanh được gửi qua mạng riêng của ứng dụng đến dịch vụ tự host, chỉ giữ trong bộ nhớ và tệp tạm trong lúc nhận dạng, sau đó bị xóa. Dung lượng tải lên tối đa 5 MiB và chỉ chấp nhận các định dạng âm thanh được hỗ trợ. Âm thanh không được lưu vào cơ sở dữ liệu hay đưa vào sự kiện huấn luyện. Mô hình Whisper `tiny` mặc định chỉ chạy CPU; yêu cầu đầu tiên có thể chậm do cần tải trọng số mô hình.

Mức khớp bản chép lời được tính bằng độ tương đồng chỉnh sửa ký tự giữa kana mong đợi và văn bản do ASR nhận dạng. Kết quả có thể sai do lỗi nhận dạng, nhiễu hoặc câu quá ngắn; không được xem là điểm chất lượng phát âm.

## Đánh giá mô hình và các giới hạn

Chạy bộ kiểm thử của dịch vụ ML bằng image kiểm thử:

```sh
docker build --target test -f services/ml-service/Dockerfile .
```

Mô hình nền dùng dữ liệu tổng hợp chỉ xác nhận pipeline hoạt động, không chứng minh người học tiến bộ hay mô hình chính xác trong thực tế. Khi so sánh mô hình, hãy theo dõi phiên bản artifact và các chỉ số đánh giá. Trước khi thay mô hình nền, cần đánh giá lại độ hiệu chỉnh và hiệu năng trên một khoảng thời gian giữ lại riêng để kiểm thử.
