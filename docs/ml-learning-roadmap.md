# Lộ trình học Machine Learning qua dự án Nihongo

Lộ trình 12 tuần dành cho người đã biết lập trình cơ bản, học khoảng 1–2 giờ mỗi ngày, 5 ngày mỗi tuần. Mục tiêu là hiểu và tự giải thích được một quy trình ML hoàn chỉnh, không chỉ gọi API hoặc chạy mô hình có sẵn.

## Kết quả mong muốn

Sau lộ trình, bạn có thể:

- Biến một nhu cầu sản phẩm thành bài toán ML có nhãn và chỉ số đo phù hợp.
- Tạo baseline, chuẩn bị dữ liệu, huấn luyện và đánh giá mô hình phân loại.
- Tránh rò rỉ dữ liệu và chọn cách chia tập kiểm thử hợp lý.
- Đưa mô hình vào dịch vụ, theo dõi phiên bản và xử lý khi mô hình không sẵn sàng.
- Trình bày được giả định, giới hạn và bằng chứng cần có trước khi khẳng định mô hình cải thiện trải nghiệm học.

## Lịch học 12 tuần

### Tuần 1 — Python cho dữ liệu

**Học:** NumPy, pandas, đọc CSV/JSON, lọc dữ liệu, xử lý giá trị thiếu và kiểu dữ liệu.

**Thực hành:** Tạo bộ dữ liệu ôn tập nhỏ; mỗi dòng là một lượt ôn, gồm trạng thái thẻ trước khi ôn và kết quả trả lời.

**Đầu ra:** Script hoặc notebook khám phá dữ liệu, có mô tả số lượng hàng, kiểu dữ liệu và các giá trị bất thường.

### Tuần 2 — Thống kê và trực quan hóa cơ bản

**Học:** Trung bình, trung vị, phương sai, phân phối, tương quan; biểu đồ histogram và biểu đồ theo nhóm.

**Thực hành:** Xem tỷ lệ trả lời sai theo số lần ôn, khoảng cách ôn và mức độ trễ hạn.

**Đầu ra:** Một báo cáo ngắn phân biệt điều dữ liệu cho thấy với điều chưa thể kết luận từ tương quan.

### Tuần 3 — Xác suất và bài toán phân loại

**Học:** Biến ngẫu nhiên, xác suất có điều kiện, xác suất dự đoán; phân loại nhị phân và hàm mất mát ở mức khái niệm.

**Thực hành:** Định nghĩa nhãn cho dự đoán SRS, chẳng hạn “trả lời sai ở lượt ôn kế tiếp”. Chốt thời điểm tạo đặc trưng và thời điểm quan sát nhãn.

**Đầu ra:** Tài liệu một trang mô tả bài toán, nhãn, đơn vị dự đoán và thời điểm dự đoán.

### Tuần 4 — Baseline và quy trình scikit-learn

**Học:** `fit`, `predict`, `predict_proba`, `Pipeline`, `StandardScaler`, logistic regression.

**Thực hành:** So sánh một quy tắc dễ hiểu (ví dụ ưu tiên thẻ có nhiều lần trả lời sai) với logistic regression.

**Đầu ra:** Kết quả baseline có thể chạy lại với cùng dữ liệu và seed.

### Tuần 5 — Chia dữ liệu đúng cách

**Học:** Train/validation/test, cross-validation, mất cân bằng nhãn và rò rỉ dữ liệu.

**Thực hành:** Chia theo thời gian: dùng lượt cũ để huấn luyện và lượt mới hơn để đánh giá. Kiểm tra không đưa kết quả tương lai vào đặc trưng.

**Đầu ra:** Sơ đồ cách chia dữ liệu và giải thích vì sao cách chia ngẫu nhiên có thể đánh giá quá lạc quan.

### Tuần 6 — Chỉ số đánh giá và hiệu chỉnh xác suất

**Học:** Precision, recall, confusion matrix, ROC-AUC, Brier score và calibration.

**Thực hành:** Đánh giá baseline và logistic regression trên cùng một tập kiểm thử; thử các ngưỡng dự đoán khác nhau.

**Đầu ra:** Bảng chỉ số kèm phần giải thích chỉ số nào quan trọng với việc xếp lịch ôn và đánh đổi giữa chúng.

### Tuần 7 — Phân tích lỗi và đặc trưng

**Học:** Phân tích false positive/false negative, tạo đặc trưng, regularization và giới hạn của feature importance.

**Thực hành:** Tìm nhóm thẻ mô hình thường xếp sai; thử bổ sung hoặc bỏ một đặc trưng mỗi lần.

**Đầu ra:** Nhật ký thí nghiệm gồm giả thuyết, thay đổi, kết quả và quyết định giữ/bỏ.

### Tuần 8 — Tái lập và quản lý mô hình

**Học:** Seed, cấu hình thí nghiệm, lưu artifact, version hóa dữ liệu/mô hình và metadata.

**Thực hành:** Huấn luyện lại mô hình SRS từ dữ liệu tổng hợp; lưu phiên bản, nguồn dữ liệu, số mẫu và chỉ số đánh giá cùng artifact.

**Đầu ra:** Quy trình huấn luyện chạy được từ lệnh dòng lệnh và có kiểm thử tự động.

### Tuần 9 — Đưa mô hình vào dịch vụ

**Học:** Inference API, kiểm tra đầu vào, timeout, logging, health check và fallback.

**Thực hành:** Gọi dịch vụ ML từ API gateway; tắt thử ML service để xác nhận SRS vẫn dùng lịch SM-2 và thông báo chế độ dự phòng.

**Đầu ra:** Demo có cả đường chạy thành công lẫn tình huống dịch vụ ML lỗi.

### Tuần 10 — Đánh giá ASR và âm thanh

**Học:** Khái niệm ASR, transcript, sai số nhận dạng, ảnh hưởng của tiếng ồn và giới hạn khi đánh giá phát âm bằng văn bản.

**Thực hành:** Thử mô hình Whisper tự host trên các đoạn âm thanh ngắn, có sự cho phép và không chứa thông tin riêng tư; so transcript với câu mẫu.

**Đầu ra:** Bộ ví dụ lỗi và mô tả rõ transcript match không đo âm vị, cao độ hay chất lượng phát âm.

### Tuần 11 — Đo tác động sản phẩm

**Học:** Giả thuyết sản phẩm, chỉ số đầu ra/đầu vào, nhóm đối chứng và các yếu tố gây nhiễu.

**Thực hành:** Thiết kế thử nghiệm so sánh thứ tự SM-2 với thứ tự ML. Chọn trước chỉ số, khoảng thời gian và điều kiện dừng; không kết luận từ dữ liệu tổng hợp.

**Đầu ra:** Kế hoạch đánh giá có tiêu chí thành công và rủi ro diễn giải sai.

### Tuần 12 — Hoàn thiện portfolio và luyện phỏng vấn

**Học:** Cách trình bày quyết định kỹ thuật, trade-off, giới hạn và bước tiếp theo.

**Thực hành:** Viết README/report mô tả bài toán, dữ liệu, baseline, cách chia tập, chỉ số, kiến trúc triển khai và quyền riêng tư. Chuẩn bị phần trình bày ngắn.

**Đầu ra:** Một demo có thể chạy lại và một báo cáo trung thực về điều mô hình đã chứng minh — cũng như điều nó chưa chứng minh.

## Nhịp học mỗi tuần

- **Buổi 1–2:** Học khái niệm và tự ghi lại giải thích bằng lời của mình.
- **Buổi 3–4:** Áp dụng vào một thí nghiệm nhỏ trong dự án.
- **Buổi 5:** Chạy lại, xem lỗi, ghi kết quả và cập nhật nhật ký thí nghiệm.

Mỗi tuần chỉ nên thay đổi một giả định hoặc một nhóm đặc trưng trong thí nghiệm, để biết thay đổi nào tạo ra kết quả.

## Nguyên tắc khi dùng dữ liệu người học

- Thu thập dữ liệu huấn luyện chỉ sau khi người học chủ động đồng ý.
- Không đưa tên, email hoặc định danh người dùng vào đặc trưng của mô hình.
- Khi người học rút lại quyền, xóa sự kiện của họ; nếu dữ liệu đó đã dùng để huấn luyện, huấn luyện lại mô hình không dùng các sự kiện ấy.
- Không lưu âm thanh luyện phát âm vào tập dữ liệu SRS.
- Khi số dữ liệu thật chưa đủ, dùng dữ liệu tổng hợp để kiểm tra kỹ thuật; không coi kết quả đó là bằng chứng mô hình hoạt động tốt với người học thật.

## Tài liệu trong dự án

- [Tính năng học tập với ML](./ml-learning-features.md): kiến trúc, cách chạy, huấn luyện và giới hạn hiện tại.
- [Dịch vụ ML](../services/ml-service/): mã nguồn mô hình SRS, đánh giá phát âm và pipeline huấn luyện.
