# Trình xem tài nguyên

Trình xem tài nguyên Babylon.js tải mọi mô hình GLB/GLTF được chọn trong `../assets/models/` vào cùng một cảnh. Trình xem cũng kiểm tra kết cấu theo đường dẫn tương đối trong gói, hiển thị lỗi tải của từng mô hình, đồng thời cho phép bạn chọn một tài nguyên và phát các nhóm hoạt ảnh của nó.

## Khởi động trình xem

Từ thư mục này:

```sh
npm install
npm run assets
```

Mở `http://localhost:5173/asset-viewer.html` nếu trình duyệt không tự động mở. Nếu cổng 5173 đang được sử dụng, chạy `npm run assets -- --port 5174` rồi mở `http://localhost:5174/asset-viewer.html`.

## Kiểm tra mô hình và hoạt ảnh

- Tất cả mô hình GLB và GLTF được tải vào cảnh; dùng bộ lọc danh mục hoặc ô tìm kiếm để tìm mô hình.
- Chọn một mô hình trong danh sách bên phải để camera tập trung vào mô hình đó.
- Mặc định, các mô hình nhân vật phát hoạt ảnh `idle`. Chọn đoạn hoạt ảnh khác, tạm dừng/tiếp tục và điều chỉnh tốc độ phát bằng các nút điều khiển.
- “Chuẩn hóa kích thước từng ô” điều chỉnh từng mô hình vừa với ô lưới của nó. Tắt tùy chọn này để so sánh kích thước gốc trong gói.
- Kéo để xoay quanh, cuộn để phóng to/thu nhỏ và dùng “Xem toàn bộ scene” để trở lại bố cục đầy đủ của các mô hình.
- Mô hình tải lỗi được hiển thị màu đỏ trong danh sách; di chuột lên mô hình để xem tệp và thông báo lỗi. Kiểm tra console của trình duyệt để xem đầy đủ lỗi nhập.

Trình xem sử dụng bộ tải Babylon.js đã cài đặt. Vite phục vụ `../assets/` làm thư mục công khai, vì vậy các mô hình có thể truy cập kết cấu theo đường dẫn tương đối trong gói; các tệp GLTF Quaternius được chọn có sẵn dữ liệu hình học/chất liệu được nhúng. Để xác minh bản dựng phát hành và xem trước, chạy:

```sh
npm run build
npm run preview
```

Sau đó mở `http://localhost:4173/asset-viewer.html`.
