# Đặc tả hệ thống lối chơi — Cấp Đảo 1–30

Các con số dưới đây là **mốc cân bằng ban đầu để làm bản mẫu**, không phải giá trị bất biến. Mục tiêu là kiểm chứng nhịp chơi và chi phí trước khi tinh chỉnh.

## Vòng lặp chơi

### Vòng lặp 5–10 phút

1. Chọn việc cần làm: tìm nước, thức ăn, vật liệu hoặc manh mối.
2. Đi tới một địa điểm gần trại, quan sát nguy cơ và thu thập.
3. Chế tạo hoặc nấu tại công trình phù hợp.
4. Dùng sản phẩm để duy trì sinh tồn hoặc hoàn thành một mục tiêu xây dựng.
5. Trở về trại, cất đồ và chọn mục tiêu tiếp theo.

### Vòng lặp dài hạn

Khám phá vùng mới → mở công thức → cải thiện hậu cần → cứu người và mở rộng khu định cư → hoàn thành dự án nâng Cấp Đảo → mở chương tiếp theo. Cấp Đảo không tăng chỉ bằng việc lặp lại một hoạt động dễ thu thập.

## Điều khiển nhân vật

| Phím / thao tác | Tác vụ mặc định |
|---|---|
| WASD | Đi bộ |
| Shift | Chạy nhanh khi còn thể lực |
| Chuột | Xoay camera góc nhìn thứ ba |
| E | Tương tác, thu thập hoặc sử dụng công trình |
| Tab | Mở hành trang |
| M | Mở bản đồ vùng từ Q09 |
| J | Mở rộng/thu gọn theo dõi nhiệm vụ |
| Q | Đổi công cụ đang cầm |
| Space | Né bước ngắn; tiêu hao thể lực |

Tất cả thao tác quan trọng có thể đổi phím. Tương tác thu thập hiển thị tên vật phẩm, công cụ phù hợp và thời gian dự kiến; không yêu cầu giữ phím quá lâu hoặc bấm nhanh liên tục.

## Chỉ số sinh tồn

Các chỉ số chạy từ 0 đến 100. Thời gian dưới đây tính theo **thời gian người chơi đang hoạt động**; đăng xuất hoặc mất kết nối không làm nhân vật đói, khát, mất máu hay bị cướp.

| Chỉ số | Cơ chế đề xuất | Cảnh báo và hậu quả |
|---|---|---|
| **Sức khỏe** | Bắt đầu 100; giảm do ngã, thú hoang, môi trường nguy hiểm hoặc đói/khát kéo dài. | Dưới 30, màn hình và chuyển động báo nguy hiểm. Về 0 thì nhân vật bị hạ gục, chưa chết vĩnh viễn. |
| **Đói** | Giảm 12 điểm mỗi ngày trò chơi 24 phút (xấp xỉ 0,5 điểm/phút hoạt động). Chạy nhiều không làm đói tăng thêm trong bản mẫu đầu. | Dưới 25, hồi thể lực chậm hơn. Về 0, mất 1 máu mỗi 60 giây. |
| **Khát** | Giảm 18 điểm mỗi ngày trò chơi 24 phút (xấp xỉ 0,75 điểm/phút hoạt động). Nắng nóng có thể tăng hao hụt tối đa 25%. | Dưới 25, chạy tiêu hao thể lực nhiều hơn. Về 0, mất 1 máu mỗi 30 giây. |
| **Thể lực** | Tối đa 100; chạy nhanh hoặc né bước tiêu hao. Hồi nhanh khi đi bộ, đứng yên hoặc nghỉ. | Về 0 thì chỉ đi bộ được trong thời gian ngắn; không tự làm nhân vật chết. |
| **Nhiệt độ / ướt lạnh** | Trạng thái theo thời tiết và trang bị, không phải thanh phải liên tục theo dõi. | Lạnh hoặc ướt lâu làm giảm hồi thể lực và có thể gây mất máu; lửa, nơi trú và quần áo khắc phục được. |

**Nhịp ăn uống mục tiêu:** một suất ăn và một lượng nước sạch cung cấp khoảng 30–40 điểm tương ứng. Người chơi thường cần bổ sung thức ăn mỗi 60–90 phút hoạt động và nước mỗi 45–70 phút, tùy điều kiện. Khoảng thời gian này cần đo lại trong chơi thử.

### Hạ gục, hồi sinh và mất đồ

- Khi sức khỏe về 0, nhân vật nằm xuống 60 giây. Trong MVP đảo là khu riêng nên không trông đợi bạn bè trực tuyến; người chơi đơn độc có thể hồi sinh tại trại an toàn, hoặc NPC hỗ trợ trong nhiệm vụ được chỉ định.
- Ba lô rơi tạo một dấu mốc có thể quay lại lấy trong 15 phút hoạt động. Chỉ vật liệu thường đang mang bị mất tối đa 10%; vật phẩm nhiệm vụ, công cụ, đồ khóa và hàng trong kho không rơi.
- Nếu không thể quay lại, ba lô được gửi về hòm thất lạc của trại với phần vật liệu còn lại.
- Không có permadeath, mất đảo chính, mất cấp hoặc mất toàn bộ kho vì một lần thất bại.

## Thu thập và tài nguyên

| Nhóm | Tài nguyên | Dùng cho |
|---|---|---|
| Thô sơ | Cành cây, gỗ, đá, lá, sợi thực vật | Dụng cụ, lửa, dây và nơi trú |
| Sinh tồn | Quả, dừa, cá, nước thô, hạt giống | Thức ăn, nước uống và nông trại |
| Chế biến | Ván gỗ, dây thừng, than, vải, gạch đất sét | Nhà ở, kho, công trình và lọc nước |
| Khám phá | Quặng sắt, linh kiện phế liệu, thủy tinh, dược liệu | Công cụ nâng cao, trạm y tế và máy móc |
| Nâng cao | Kim loại tinh luyện, nhựa cây, linh kiện điện, vật liệu sinh học | Xưởng, Trạm Khí Tượng và cấp đảo cuối |
| Hàng hải | Gỗ đóng tàu, vải buồm, dây, đinh kim loại, la bàn | Tàu, bến cảng và giao dịch ở Cấp 30 |

### Quy tắc thu thập

- Tài nguyên thô nằm ở các điểm khai thác rõ ràng; công cụ thích hợp tăng sản lượng và giảm thời gian thu thập.
- Chặt cây cần **Rìu đá** trên tay; khai thác tảng đá và quặng sắt cần **Cuốc đá**. Quặng sắt thô xuất hiện từ Cấp 4 ở rừng sâu và mỏ đá trên đồi (dùng cho bộ thu cứu hộ và dự án Cấp 5); tinh luyện thành thỏi sắt vẫn cần lò nung ở Cấp 19.
- Điểm khai thác thường cho 2–6 đơn vị mỗi lượt, tùy công cụ và loại điểm tài nguyên. Tài nguyên phổ biến hồi lại trong khoảng 15–30 phút; tài nguyên hiếm trong 30–60 phút.
- Nguồn gỗ, đá, nước và thức ăn cơ bản có phương án thay thế ở mọi điểm bắt đầu; không bắt người chơi phải chọn đúng vùng mới qua được cốt truyện.
- Nhiệm vụ chính không yêu cầu vật liệu hiếm chỉ có thể lấy từ điểm ngẫu nhiên.
- Hạt giống và cây trồng cho nguồn thức ăn ổn định nhưng không thay thế hoàn toàn việc khám phá.

### Điểm tài nguyên bản mẫu (Cấp 1–5)

| Điểm tài nguyên | Vùng | Công cụ | Mỗi lượt | Số lượt | Hồi lại (phút hoạt động) |
|---|---|---|---|---:|---:|
| Cây rừng | Rừng Bắc, rừng Đông Nam, rải rác | Rìu đá | 3 gỗ | 3 | 20 |
| Cây dừa | Bờ biển | Tay | 3 lá dừa | 2 | 15 |
| Bụi sợi | Bãi sợi Tây Nam, rừng | Tay | 3 sợi | 3 | 15 |
| Cành khô | Rừng, đồng cỏ | Tay | 3 cành | 2 | 15 |
| Sỏi | Đồng cỏ, rừng, bờ biển | Tay | 2 đá | 2 | 15 |
| Gỗ trôi dạt | Bờ biển | Tay | 2 gỗ | 1 | 25 |
| Tảng đá | Mỏ đá trên đồi, rừng sâu | Cuốc đá | 3 đá | 3 | 25 |
| Mạch quặng sắt | Mỏ đá trên đồi, rừng sâu | Cuốc đá | 2 quặng sắt | 2 | 45 |

### Chế biến sơ cấp

| Sản phẩm | Công thức mẫu | Mở khóa |
|---|---|---:|
| Dây thừng | 3 sợi thực vật → 1 dây | 1 |
| Ván gỗ | 2 gỗ → 1 ván tại bàn kế hoạch của trại (bàn chế tạo sau này) | 4 |
| Than | 2 gỗ → 1 than tại bếp lửa | 3 |
| Vải thô | 4 sợi thực vật → 1 vải tại bàn kế hoạch | 5 |
| Nước sạch | Đun 1 nước thô + 1 cành cây hoặc 1 than tại bếp; hoặc lọc 1 nước thô + 1 than tại bộ lọc | 2 |
| Thỏi sắt | 3 quặng sắt + 2 than tại lò nung | 19 |
| Đinh kim loại | 1 thỏi sắt → 4 đinh tại xưởng | 20 |
| Thủy tinh | 2 cát + 1 than tại lò nung | 19 |
| Kim loại tinh luyện | 2 thỏi sắt + 1 than tại lò nung | 22 |
| Vật liệu sinh học | 3 dược liệu + 1 nhựa cây tại nhà kính | 24 |
| Linh kiện điện | 2 linh kiện phế liệu + 1 kim loại tinh luyện + 1 thủy tinh tại xưởng | 26 |
| Vải buồm | 2 vải + 1 nhựa cây tại bàn chế tạo | 30 |

## Công thức chế tạo ban đầu

Đây là bảng giá đầu tiên để dựng bản mẫu. Công thức có thể thay đổi sau khi đo thời gian thu thập và tốc độ hao hụt chỉ số.

| Vật phẩm / công trình | Công thức mẫu | Mở khóa |
|---|---|---:|
| Rìu đá | 2 cành, 2 đá, 2 sợi | 1 |
| Dao đá | 1 đá, 2 sợi | 1 |
| Cuốc đá | 3 cành, 3 đá, 2 dây | 2 |
| Bếp lửa | 6 cành, 4 đá | 1 |
| Mái trú tạm | 12 gỗ, 10 lá, 6 dây | 1 |
| Bình hứng mưa | 8 gỗ, 4 lá, 3 dây | 2 |
| Giá phơi thức ăn | 6 gỗ, 4 dây | 3 |
| Bàn chế tạo | 12 gỗ, 6 đá, 4 dây | 4 |
| Bộ lọc nước | 6 gỗ, 4 than, 2 vải | 5 |
| Hòm chứa đồ | 10 gỗ, 4 dây | 5 |
| Trạm chỉ huy | 20 ván, 10 đá, 6 dây | 5 |
| Dây vịn qua suối | 8 gỗ, 4 đá, 2 dây | 6 |
| Luống trồng | 8 gỗ, 2 dây | 7 |
| Cá nướng | 1 cá, 1 nhiên liệu | 2 |
| Suất ăn nấu | 1 cá, 1 rau/quả, 1 nhiên liệu | 5 |
| Băng vải | 2 vải, 1 dược liệu | 8 |
| Bộ thu cứu hộ | 3 linh kiện phế liệu, 2 dây, 2 quặng sắt tại bàn kế hoạch của trại | 4 |
| Bè ven bờ | 12 ván, 4 dây, 2 vải | 14 |
| Bộ sửa máy phát | 3 linh kiện phế liệu, 2 dây tại bàn chế tạo | 15 |
| Nhà ở kiên cố | 30 ván, 12 đá, 10 dây | 10 |
| Vườn mở rộng | 12 gỗ, 8 lá, 4 hạt giống | 10 |
| Cầu dây | 14 gỗ, 8 dây | 12 |
| Trạm quan sát (sửa chữa) | 6 ván, 4 dây, 2 linh kiện phế liệu | 12 |
| Bàn nghiên cứu | 10 ván, 4 linh kiện phế liệu, 4 dây | 13 |
| Xưởng chế tạo | 16 ván, 8 đá, 6 linh kiện phế liệu | 15 |
| Kho trung chuyển | 16 ván, 8 đá, 6 dây | 17 |
| Cầu gia cố | 18 gỗ, 8 dây, 4 ván | 17 |
| Trạm tiền tiêu | 24 ván, 12 đá, 8 dây | 21 |
| Trạm y tế | 16 gỗ, 8 vải, 6 dược liệu | 18 |
| Lò nung | 18 đá, 8 đất sét, 6 than | 19 |
| Áo giữ ấm | 4 vải, 2 dây, 6 lá tại bàn chế tạo | 19 |
| Giá đọc dữ liệu | 8 ván, 4 thỏi sắt, 2 linh kiện phế liệu | 20 |
| Nhà kính nhỏ | 20 gỗ, 10 kính, 6 dược liệu | 24 |
| Thuyền khảo sát nhỏ | 16 ván, 6 dây, 4 vải | 22 |
| Bộ cách điện | 2 vải, 1 nhựa cây tại xưởng | 26 |
| Cột điện | 2 ván, 1 dây, 1 linh kiện phế liệu mỗi cột | 26 |
| La bàn hàng hải | 2 linh kiện phế liệu, 1 thủy tinh, 1 đinh kim loại | 27 |
| Xưởng đóng tàu | 40 ván, 20 dây, 12 vải, 10 đinh kim loại | 30 |
| Bến cảng an toàn | 16 ván, 10 dây, 8 đinh kim loại | 30 |
| Thuyền hàng hạng nhẹ | 24 ván, 8 vải buồm, 10 dây, 4 đinh kim loại | 30 |
| Tàu tuần tra căn bản | 18 ván, 4 vải buồm, 8 dây, 8 đinh kim loại | 30 |

Cá nướng hồi 30 đói; suất ăn hồi 35 đói và 5 sức khỏe; nước sạch hồi 35 khát; băng vải hồi 20 sức khỏe và có thời gian dùng. Nhiên liệu dùng nấu ăn là 1 cành cây hoặc 1 than. Ngồi nghỉ ở nơi trú an toàn hồi 1 sức khỏe mỗi phút khi không đói/khát, tối đa 15 điểm mỗi lần nghỉ.

Công trình xây theo dạng dự án: xác nhận bản thiết kế, nộp vật liệu một lần hoặc theo nhiều đợt, rồi dựng công trình. Cơ bản chế tạo tức thời; chế tạo nâng cao có hàng chờ ngắn (mục tiêu 15–90 giây) nhưng không tiếp tục chạy khi người chơi ngoại tuyến.

Trong bản mẫu Q06–Q10, công trình nhiệm vụ được dựng tức thời; ký quỹ
Q10 giữ riêng chi phí nâng cấp cho đến khi xác nhận cấp. Hủy dự án và hoàn
trả sau khi nộp chưa được triển khai. Luống cần tưới và 30 phút hoạt động để
thu hoạch; Duy sản xuất theo thời gian hoạt động sau khi được phân công.

## Hành trang, kho và chế biến

- Hành trang mặc định có 24 ô, không có giới hạn tải trọng riêng trong MVP; vật liệu, thức ăn/nước và công cụ có giới hạn xếp chồng khác nhau.
- Trang bị gồm 6 ô: đầu, thân, chân, giày, tay cầm (công cụ) và lưng (ba lô). Nhân vật tiếp đất với áo phao, quần vải, giày vải và ba lô cứu hộ; đồ đang mặc không chiếm ô hành trang và ba lô không thể tháo khi đang chứa đồ.
- Hòm, kho và trạm chế biến thuộc về khu định cư của người chơi. Vật phẩm trong kho không rơi khi bị hạ gục.
- Vật liệu thô có thể chế biến thành ván, dây, than, vải và kim loại. Chế biến tăng giá trị nhưng cần công trình, thời gian ngắn và đầu vào hữu hạn.
- Không có độ bền trên mọi vật dụng. Chỉ công cụ và trang bị dùng nhiều mới có độ bền; sửa chữa rẻ hơn chế tạo mới.
- Không có tiền tệ trả phí ảnh hưởng sức mạnh trong MVP.

## Kinh tế và giao dịch

- Từ Cấp 1–29: không chuyển vật phẩm giữa người chơi. Kênh xã hội gồm kênh thế giới, bạn bè và tin nhắn.
- Từ Cấp 30: mở giao dịch hàng hóa an toàn qua chợ / bến; hai bên phải đạt Cấp 30 trở lên. Không trao đổi vật phẩm nhiệm vụ, vật phẩm khóa hoặc tiền tệ trả phí.
- **Hải Tệ** là tiền tệ mềm, kiếm qua hợp đồng NPC, mốc khám phá và bán hàng hóa; không mua trực tiếp bằng tiền thật trong MVP.
- Giao dịch người chơi dùng cơ chế ký quỹ: vật phẩm và tiền được giữ tạm, chỉ chuyển cho cả hai bên khi đơn được máy chủ xác nhận hoàn tất. Hủy hoặc hết hạn trả lại nguyên trạng.
- Phí giao dịch ban đầu: 2%, làm tròn xuống và có mức tối thiểu nhỏ; có thể điều chỉnh sau khi kiểm tra lạm phát.
- Tài nguyên nhiệm vụ chính có nguồn cung NPC hoặc cách tự khai thác; không bắt buộc mua từ người chơi khác.

## Cấp Đảo, yêu cầu và nhịp chơi

Cấp Đảo là tiến trình dự án, không phải thanh XP lặp vô hạn. Để tăng một cấp, người chơi:

1. Hoàn thành nhiệm vụ cốt truyện của cấp hiện tại.
2. Xây hoặc nâng cấp hạng mục hậu cần tương ứng.
3. Nộp nhóm vật liệu của giai đoạn vào bảng kế hoạch.
4. Xác nhận dự án nâng cấp. Vật liệu không bị trừ nếu người chơi hủy trước khi xác nhận.

Nhiệm vụ chính nên cung cấp khoảng 70% vật liệu cần thiết cho cấp kế tiếp; phần còn lại đến từ khám phá, thu thập hoặc nhiệm vụ phụ. Mục tiêu là không quá 15–20 phút thu thập lặp lại để vượt một cấp thông thường.

| Chặng | Trọng tâm yêu cầu | Thời gian chơi mục tiêu |
|---|---|---:|
| Cấp 1–5 | Dụng cụ, lửa, nước sạch, nơi trú, cứu Linh | 45–60 phút |
| Cấp 6–10 | Nguồn thức ăn, nhà ở, cứu nhóm Duy, phòng vệ trại | 1,5–2 giờ |
| Cấp 11–15 | Công cụ khai mỏ, trạm quan sát, cứu An, máy phát | 2,5–3,5 giờ |
| Cấp 16–20 | Cầu và kho trung chuyển, trạm y tế, Cao Nguyên Sương | 3–4 giờ |
| Cấp 21–25 | Khám phá Trung Tâm, bộ phận tháp và cộng đồng tự chủ | 4–5 giờ |
| Cấp 26–30 | Điện, hiệu chuẩn, ứng phó bão và bến đóng tàu đầu tiên | 4–5 giờ |

**Tổng mục tiêu:** khoảng 16–20 giờ chơi có nhiệm vụ; người chơi tự do có thể lâu hơn. Không dùng năng lượng giới hạn mỗi ngày hoặc chờ thời gian thực nhiều giờ làm cổng tiến trình chính.

### Dự án mở rộng lớn

Định mức vật liệu dưới đây là ước lượng đầu tiên để chơi thử; tài nguyên nhiệm vụ và công trình thường được tính riêng.

| Cấp | Dự án yêu cầu | Nhóm vật liệu bổ sung dự kiến |
|---:|---|---|
| **5** | Trạm chỉ huy, kho và nơi ở cho người sống sót | 40 gỗ, 20 đá, 12 dây, 6 quặng sắt |
| **10** | Nhà kiên cố, vườn và nguồn nước dự trữ | 60 ván, 30 đá, 20 dây, 12 vải |
| **15** | Xưởng, máy phát và công cụ khai mỏ | 70 ván, 24 quặng sắt, 12 linh kiện phế liệu |
| **20** | Trạm y tế, kho trung chuyển và tuyến đường | 80 ván, 30 thỏi sắt, 16 dược liệu |
| **25** | Khu dân cư hoàn chỉnh và tiền trạm Trung Tâm | 100 ván, 40 kim loại tinh luyện, 20 linh kiện phế liệu |
| **30** | Hoàn tất tháp, xưởng đóng tàu, thuyền hàng và tàu tuần tra căn bản | 120 ván, 30 đinh kim loại, 20 vải buồm, 12 linh kiện điện |

## Điều kiện thất bại và phục hồi

- Không có permadeath hoặc mất Cấp Đảo. Rủi ro là tạm mất thời gian, vật liệu đang mang và độ bền công cụ.
- Thú hoang và thời tiết có tín hiệu cảnh báo; khu vực nhiệm vụ không đặt người chơi vào trạng thái không thể tránh hoặc chuẩn bị.
- Hạ gục không chặn nhiệm vụ chính: người chơi có thể lấy lại ba lô, nhờ cứu hộ hoặc hồi sinh ở trại.
- Trò chơi tự lưu khi hoàn thành nhiệm vụ, nâng cấp, xây công trình, rời đảo và giao dịch; chi tiết lưu mạng xem [MULTIPLAYER.md](./MULTIPLAYER.md).
