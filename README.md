# Sinh Tồn Hoang Đảo

Bộ thiết kế trò chơi sinh tồn 3D ít đa giác trên trình duyệt, trực tuyến từ đầu. MVP có phạm vi Cấp Đảo 1–30; Cấp 31–50 là kế hoạch nội dung sau MVP. Tài liệu này là đầu mối điều hướng, không phải mã nguồn trò chơi.

## Đọc theo thứ tự

1. [GAMEPLAY.md](./biz/GAMEPLAY.md) — ý tưởng, bản đồ và trụ cột thiết kế.
2. [MVP.md](./biz/MVP.md) — phạm vi, lát cắt phát triển và tiêu chí nghiệm thu.
3. [IMPLEMENTATION_PLAN.md](./biz/IMPLEMENTATION_PLAN.md) — thứ tự triển khai, đầu việc, quan hệ phụ thuộc và điều kiện nghiệm thu.
4. [GAME_LOGIC.md](./biz/GAME_LOGIC.md) — luật trạng thái, sinh tồn, chế tạo, tiến trình, trực tuyến và phục hồi lỗi.
5. [QUESTS_MVP.md](./biz/QUESTS_MVP.md) — điều kiện, bước thực hiện, nhánh và kết quả Q01–Q30.
6. [SYSTEMS.md](./biz/SYSTEMS.md) — chỉ số, công thức, tài nguyên và giá trị cân bằng khởi đầu.
7. [ASSET_CATALOG.md](./biz/ASSET_CATALOG.md) — mô hình 3D đã chọn, đường dẫn tệp và giấy phép.
8. [TECHNICAL.md](./biz/TECHNICAL.md) — kiến trúc và công nghệ.
9. [renderer-benchmark/README.md](./renderer-benchmark/README.md) — lệnh chạy trình xem để kiểm tra mô hình và hoạt ảnh.

## Chạy bản mẫu hiện tại

- Phía giao diện React/Babylon.js: xem [apps/client/README.md](./apps/client/README.md).
- Phía máy chủ NestJS/PostgreSQL: xem [apps/server/README.md](./apps/server/README.md).
- PostgreSQL cục bộ đã có cơ sở dữ liệu `desert_island_survival`. Hãy tự điền cấu hình vào `apps/server/.env` từ `.env.example`; tệp `.env` không được đưa vào Git.
- Triển khai dev Docker Hub/GitOps/Argo CD: xem [DEPLOYMENT.md](./biz/DEPLOYMENT.md).

## Tài liệu tham khảo

- [STORY.md](./biz/STORY.md) — cốt truyện Cấp 1–50.
- [QUESTS.md](./biz/QUESTS.md) — tổng quan tuyến nhiệm vụ Cấp 1–50; phần MVP chi tiết ở [QUESTS_MVP.md](./biz/QUESTS_MVP.md).
- [PROGRESSION.md](./biz/PROGRESSION.md) — mốc cấp, mở khóa và công trình.
- [CHARACTERS.md](./biz/CHARACTERS.md) — nhân vật và cộng đồng.
- [MULTIPLAYER.md](./biz/MULTIPLAYER.md) — trò chuyện, bảo hộ, giao dịch và chơi mạng.
- [NAVAL.md](./biz/NAVAL.md) — thiết kế hàng hải sau khi mở khóa.
- [USER_FEEDBACK_2026-12-13.md](./biz/USER_FEEDBACK_2026-12-13.md) — phản hồi và các đầu việc liên quan.

## Mức độ sẵn sàng

Phía giao diện/phía máy chủ đã hoàn thành lát cắt Q01–Q05 (Cấp 1–5) trên một hòn đảo có đồi, rừng rậm phía Bắc, mỏ đá và mạch quặng sắt: người chơi chế rìu/cuốc đá, chặt cây, khai thác đá và sắt, bện dây, xẻ ván, quản lý hành trang 24 ô và trang bị (phím Tab), đi tới các điểm đánh dấu và nhấn `E` để làm nhiệm vụ, lưu tiến trình vào PostgreSQL, qua bão và nâng đảo lên Cấp 5. Máy chủ kiểm tra vị trí, khoảng cách và tốc độ di chuyển cho mọi thao tác. Kênh thế giới, bạn bè, tin nhắn riêng, tắt tiếng/chặn/báo cáo chạy qua Socket.IO dùng chung phiên đăng nhập. Lệnh chạy, chuyển đổi dữ liệu và kiểm thử (gồm kiểm thử tích hợp trên cơ sở dữ liệu `*_test`) nằm trong README của [apps/client](./apps/client/README.md) và [apps/server](./apps/server/README.md). Còn cần đo trên thiết bị cấu hình thấp nhất và chơi thử với người chơi thật để chỉnh nhịp 45–60 phút; tương tác trong thế giới cho Q06–Q10 là phần tiếp theo.
