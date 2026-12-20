# Hàng hải và chiến đấu đảo

Đây là đặc tả hệ thống dự kiến sau khi mở vùng biển. Cấp 30 trong MVP giới thiệu xưởng tàu, thuyền cơ bản, tuyến hàng an toàn và một tình huống né cướp biển; hạm đội lớn, hải chiến PvP và chiếm đảo người chơi để sau MVP.

## Điều khiển thuyền

Điều khiển theo kiểu arcade có quán tính nhẹ, không mô phỏng hàng hải phức tạp.
Chuyến hướng dẫn Q30 hiện có chế độ này trong bảng biển, bên cạnh cách lái
theo hướng cũ. Máy chủ kiểm tra chuyển động và chướng ngại; khi dừng gửi điều
khiển, tàu không tiếp tục đi ngoại tuyến. Đây chưa phải mô phỏng sóng nước
hoặc hệ thống hư hại và cứu hộ mô tả dưới đây.
Trong chế độ quán tính, W tiến, S giảm tốc rồi lùi, Space phanh cả hai
chiều; khi bẻ lái tàu trượt ngang rồi giảm dần. Phải dừng cả chuyển động dọc
và ngang trước khi đổi chế độ; tải lại khi đang trôi tiếp tục ở chế độ này.

| Điều khiển | Tác vụ |
|---|---|
| W / S | Tăng / giảm ga hoặc lực buồm |
| A / D | Bẻ lái trái / phải |
| Shift | Mở buồm để tăng tốc khi điều kiện thuận |
| Space | Thả neo hoặc giảm tốc khẩn cấp |
| Chuột | Xoay camera và chọn điểm nhìn |
| E | Lên / xuống thuyền, tương tác với bến |
| Tab | Xem khoang hàng và trạng thái tàu |

- Camera góc nhìn thứ ba, có tùy chọn kéo xa để xem tuyến đi.
- Tốc độ tăng giảm từ từ; tàu không đổi hướng tức thì. Vùng đá ngầm và sóng lớn được báo trước trên bản đồ.
- Hướng gió ảnh hưởng tốc độ tối đa nhưng không khiến thuyền buồm đứng yên hoàn toàn; hành trình phải luôn có phương án điều khiển.
- Không cho thuyền mắc kẹt vĩnh viễn: có lệnh cứu hộ tại bến, đổi lại một khoản phí và thời gian sửa chữa.
- Mục tiêu hiệu năng: tối đa một tàu người chơi được điều khiển trực tiếp trên máy khách; các tàu hộ tống dùng hành vi đơn giản, không mô phỏng thủy động lực học.

## Vai trò và chỉ số tàu

Mỗi tàu có các thuộc tính:

- **Thân tàu:** điểm hỏng; nếu cạn thì tàu bị vô hiệu hóa và kéo về bến sau sự kiện.
- **Tốc độ:** thời gian đi tuyến và khả năng thoát khỏi nguy hiểm.
- **Sức chứa:** số ô / tải trọng hàng hóa.
- **Thủy thủ:** số người cần để vận hành hiệu quả.
- **Tầm hoạt động:** quãng đường an toàn trước khi cần tiếp tế.
- **Phòng thủ:** khả năng chống hư hại khi gặp bão hoặc giao tranh.

| Tàu | Mục đích | Mở khóa dự kiến |
|---|---|---:|
| Bè / thuyền nhỏ | Thám hiểm gần bờ, không giao tranh | Trước Cấp 30 |
| Thuyền hàng hạng nhẹ | Giao thương, chở vật liệu | 30 |
| Tàu tuần tra | Báo động, hộ tống gần bờ và giúp tránh nguy cơ NPC | 30 |
| Tàu hộ tống | Bảo vệ đoàn hàng, cứu hộ | 35 |
| Tàu trinh sát | Tìm tuyến ngắn và đảo chưa khám phá | 38 |
| Tàu chiến | Giao tranh trong vùng tranh chấp | 40 |
| Tàu vận tải / soái hạm | Chiến dịch xa và chỉ huy nhiều tàu | 45–50 |

Giới hạn hạm đội khuyến nghị: tối đa 2 tàu hoạt động ở cấp 30, 3 ở cấp 35, 5 ở cấp 40, 7 ở cấp 45 và 10 ở cấp 50. Trong giao tranh, một tàu là soái hạm do người chơi điều khiển; tàu khác nhận lệnh **hộ tống**, **giữ vị trí**, **rút lui** hoặc **hỗ trợ mục tiêu**.

## Vòng lặp hải chiến

1. Chọn tuyến và kiểm tra cảnh báo, nhiên liệu / vật tư, tải trọng cùng sức khỏe thủy thủ.
2. Phát hiện nguy cơ trên bản đồ; quyết định đổi hướng, bỏ hàng hoặc vào giao tranh.
3. Trong giao tranh, điều khiển soái hạm để giữ khoảng cách và góc bắn; đưa lệnh ngắn cho tàu hộ tống.
4. Mục tiêu có thể là bảo vệ đoàn hàng, vô hiệu hóa tàu đối thủ, giải cứu tù binh hoặc chiếm điểm neo.
5. Sau trận, sửa tàu, cứu thủy thủ, hoàn tất hợp đồng và quyết định có tiếp tục hành trình hay quay về.

Chiến đấu thời gian thực có nhịp vừa phải, không yêu cầu thao tác bắn liên tục. Tàu dùng vũ khí hải quân hư cấu ở mức arcade; người chơi cần điều hướng, giữ khoảng cách và dùng lệnh hạm đội. MVP không triển khai hệ thống vũ khí hoặc hải chiến người chơi.

## Cơ chế chiếm và giữ đảo

### Đảo chưa có chủ

1. Khảo sát đảo, tài nguyên, nguy cơ môi trường và điểm neo.
2. Đưa đội đổ bộ / vật liệu tới điểm dựng tiền đồn.
3. Hoàn thành mục tiêu PvE (sửa trạm, dọn lối, sơ tán NPC hoặc ổn định khu sinh thái).
4. Đặt cờ tiền đồn và chọn công trình khai thác / kho / hải đăng.
5. Lập tuyến tiếp tế; tiền đồn không tự duy trì nếu thiếu chuyến vận tải.

### Đảo hoặc tiền đồn của người chơi

- PvP chỉ mở từ Cấp Đảo 40, trong vùng tranh chấp được công bố. Cả bên tấn công và phòng thủ phải đủ điều kiện và chủ động tham gia chế độ này.
- Ghép cặp theo cấp đảo, quy mô hạm đội và sức mạnh trang bị; không cho chọn người chơi mới làm mục tiêu.
- Đảo chính của người chơi không thể bị xóa sổ hoặc chiếm vĩnh viễn. Nội dung tranh chấp là tiền đồn, điểm neo hoặc quyền khai thác trên đảo mở rộng.
- Trước trận, bên phòng thủ nhận cảnh báo và thời gian chuẩn bị. Trong sự kiện, hai bên bảo vệ / chiếm các điểm mục tiêu để lấp thanh kiểm soát.
- Chiếm thành công cho quyền khai thác có thời hạn; chủ cũ có thời gian phản công, thương lượng hoặc sơ tán một phần hàng hóa.
- Không cho phá hoại nhà ở, xóa nhân vật, lấy vật phẩm khóa hoặc phá hủy toàn bộ kho.

Thông số như thời lượng báo trước, thời gian giữ đảo và giới hạn chiến dịch cần được thử nghiệm; hướng thiết kế ưu tiên là tranh chấp có thể phục hồi thay vì mất mát vĩnh viễn.

## Hậu quả khi thua

| Thua trong | Hậu quả dự kiến |
|---|---|
| Bão / cướp biển NPC | Tàu bị kéo về bến với hư hại; hàng chuyến đó có thể mất một phần; kho chính không bị ảnh hưởng |
| PvE chiếm đảo | Đội rút lui, tiêu hao thời gian và vật tư; nhiệm vụ có thể thử lại |
| PvP trên biển | Tàu cần sửa; chỉ hàng đánh dấu là hàng rủi ro mới có thể bị lấy |
| Phòng thủ tiền đồn PvP | Mất quyền khai thác tạm thời; tiền đồn có thể phản công / tái chiếm |

Không có permadeath, mất đảo quê nhà, mất cấp hoặc mất toàn bộ tài sản khi thua.

## Ngoài phạm vi MVP

- Hải chiến PvP trực tiếp.
- Đội tàu do AI điều khiển theo đội hình phức tạp.
- Chiếm đảo người chơi, bang hội và liên minh.
- Bản đồ đại dương không giới hạn hoặc giả lập gió / sóng vật lý chi tiết.
