# Phản hồi chơi thử và kế hoạch xử lý

Ngày ghi nhận: 13/12/2026. Người chơi đã đưa đảo lên cấp 14 và đang làm
nhiệm vụ cấp 15. Đây là phản hồi từ trải nghiệm thực tế; các lỗi được mô tả
chưa mặc nhiên có nguyên nhân đã xác minh.

## Phản hồi

1. Người chơi có thể chạy qua suối nhỏ, trông không hợp lý.
2. Khi lại gần cây, nhà, nhân vật, nên thấy tên; có một nút bật/tắt tên cho
   tất cả.
3. Kích thước lều, công trình, cây, động vật cần phù hợp với nhân vật hơn.
4. Cầu bắc qua suối đang bị sai.
5. Chế tạo cần thanh tiến trình: vật phẩm thường khoảng 1 giây; vật phẩm tốt
   hoặc khó hơn mất vài giây đến 10 giây.
6. Chặt gỗ và khai thác tài nguyên cũng cần thanh tiến trình.
7. Ở nhiệm vụ cấp 10, khi Duy đang được giao việc và người chơi thu thập tài
   nguyên khác, xuất hiện thông báo đảo thay đổi và yêu cầu tải lại. Đề xuất
   máy chủ gửi sự kiện Socket.IO để tự đồng bộ.
8. Hành trang nên có hai tab: **Nhân vật** (thông tin, trang bị, vật phẩm) và
   **Chế tạo** (danh sách trang bị có thể chế tạo), bố cục gọn, ít phải cuộn.
9. Cần biểu tượng trên màn hình và phím tắt mở bảng công trình có thể xây.
10. Thông báo lỗi làm màn hình chơi bị đẩy xuống; nên dùng vị trí cố định hoặc
    toast để không làm thay đổi bố cục.
11. Người chơi chạy xuyên qua cầu bắc qua suối.
12. Một số mô hình động vật chỉ đứng tĩnh; cần tìm mô hình thay thế, đặc biệt
    là gấu.
13. Bảng thao tác nên tách tab thao tác người chơi và tab giao NPC thu thập.
    NPC cần công cụ; người chơi cần chế tạo thêm công cụ để giao cho NPC.
14. Thay tia sáng chiếu xuống mục tiêu bằng biểu tượng dấu `?` xuất hiện khi
    người chơi đến gần.
15. Có khoảng 3–5 loại cây trồng, thời gian trưởng thành và thu hoạch khác
    nhau; cây chín có hoạt ảnh dễ nhận biết và có cơ chế lấy hạt giống.
16. Lỗi thông báo hiển thị nguyên văn: `Hãy hoàn thành trước: {{requirement}}`.
17. Ở nhiệm vụ cấp 14, bè có thể đi trên đất liền; hồ quá nhỏ và nên thông ra
    biển.
18. Nhiệm vụ cứu An cấp 14 có khoảng cách giữa các vị trí quá ngắn; cần kéo
    dài hành trình.
19. Sau khi mất máu không thấy hồi máu; chưa rõ cách hồi phục.
20. Thường gặp thông báo trạng thái đảo không đồng bộ, cần tải lại; cần tìm
    nguyên nhân và tự đồng bộ, có thể dùng sự kiện Socket.IO từ máy chủ.

## Hiện trạng cần lưu ý

- Theo tài liệu hiện tại, suối đang là yếu tố trực quan; cần kiểm tra và thống
  nhất quy tắc vượt suối trước khi thay đổi va chạm (1, 4, 11).
- Đã có tiến trình thu thập ngắn và thao tác cho mượn công cụ cho Duy theo
  tài liệu/kế hoạch hiện tại. Cần tái hiện xem vì sao người chơi chưa thấy
  hoặc chưa hiểu, không coi phản hồi 6 và 13 đã được giải quyết.
- Máy chủ kiểm tra phiên bản trạng thái khi nhận lệnh. Điều này là điểm cần
  khảo sát cho 7 và 20, chưa đủ để kết luận nguyên nhân từng lần xung đột.
- Đã có vật phẩm và trạm y tế hồi máu theo kế hoạch hiện tại; cần kiểm tra
  khả năng tiếp cận và giải thích trong trải nghiệm thực tế cho phản hồi 19.
- Q14 hiện được tài liệu mô tả là nguyên mẫu; thay đổi hồ, bè và tuyến cứu hộ
  cần kiểm tra tính tương thích với bản lưu cũ.

## Danh sách công việc

Các ô sau chỉ đánh dấu hoàn thành sau khi triển khai **và kiểm thử**. Thứ tự
ưu tiên là đề xuất; các thay đổi về luật chơi và nội dung mới cần đối chiếu
với tài liệu thiết kế trước khi thực hiện.

### Ưu tiên 1 — Lỗi và khả năng tiếp tục chơi

- [ ] **FB-01 — Tự đồng bộ trạng thái** (7, 20): tái hiện khi Duy làm việc
  đồng thời người chơi thu thập; ghi nhận phiên bản, lệnh, heartbeat và sự
  kiện liên quan để tìm nguyên nhân. Thiết kế cập nhật tự động, cân nhắc
  Socket.IO và tải lại snapshot khi kết nối lại hoặc thiếu sự kiện. Không để
  snapshot cũ ghi đè mới; xử lý xung đột, mất kết nối, nhiều tab và lệnh
  đang xử lý. Chỉ thử lại lệnh khi an toàn, giữ idempotency; nếu không thể
  tiếp tục phải báo rõ thay vì âm thầm mất thao tác hoặc thưởng hai lần.
  - [x] Giữ snapshot mới hơn khi tải lại sau xung đột, tải thủ công hoặc cập
    nhật sau giao dịch; hai trường hợp đầu đã được kiểm tra phản hồi đến trễ.
  - [x] Tải lại snapshot khi kết nối Socket.IO trở lại và báo lỗi tải lại;
    đã kiểm tra bằng Socket.IO giả lập.
  - [x] Báo khi lệnh di chuyển không được xác nhận; đã kiểm tra bằng Socket.IO
    giả lập. Chưa bao phủ mọi trường hợp ngắt kết nối hoặc sửa lệch vị trí.
  - [x] Hiển thị kết nối thời gian thực riêng với trạng thái API, bằng cả tiếng
    Việt và tiếng Anh; đã kiểm tra chuyển trạng thái và giao diện cỡ nhỏ.
  - [x] Tải lại tiến trình khi tab trở lại hiển thị mà không gửi thêm heartbeat;
    giữ snapshot mới hơn và báo lỗi tải lại.
  - [x] Bỏ qua kết quả hoặc lỗi heartbeat của phiên đã đăng xuất; đã kiểm tra
    phản hồi thành công và thất bại đến trễ bằng trình duyệt giả lập.
  - [x] Không áp dụng trạng thái hoặc lỗi tải ban đầu và sau đăng nhập của
    phiên cũ khi đã đăng xuất hoặc đổi tài khoản; không kẹt màn hình chờ.
  - [x] Không áp dụng trạng thái tải thủ công hoặc sau giao dịch của phiên cũ
    cho tài khoản mới; phản hồi cũ cũng không xóa lỗi mới.
  - [x] Bỏ qua lỗi xác nhận hoạt động động vật đến sau khi rời cảnh hoặc đổi
    phiên, nhưng vẫn báo lỗi khi yêu cầu còn hiệu lực.
    Các trường hợp trên đã kiểm tra bằng API và Socket.IO giả lập; chưa thay
    thế kiểm thử nhiều phiên với máy chủ thực.
  - [x] Sau lệnh game thành công và sau heartbeat, máy chủ gửi snapshot đã
    lưu tới các kết nối của cùng tài khoản; không gửi khi lệnh thất bại.
  - [x] Máy khách tự áp dụng snapshot thời gian thực có phiên bản mới hơn;
    bỏ qua phiên bản cũ hoặc bằng và báo dữ liệu sự kiện không hợp lệ.
  - [x] Không để phản hồi tải ban đầu ghi đè tiến trình thời gian thực mới.
    Đã kiểm thử hai tab trình duyệt với máy chủ/PostgreSQL tách biệt, phòng
    tài khoản và tiến trình heartbeat qua Socket.IO thực, cùng trường hợp
    đảo thứ tự và dữ liệu lỗi bằng trình duyệt giả lập.
  - [x] Đồng bộ túi đồ và bảng chợ của tài khoản bị ảnh hưởng sau khi đăng bán
    hoặc bán cho NPC; lệnh lỗi và yêu cầu phát lại không phát thay đổi giả.
  - [x] Đồng bộ người mua và người bán sau khi mua hoặc hủy đơn; giữ vị trí
    đang di chuyển trong snapshot gửi đi.
  - [x] Đồng bộ hoàn trả khi hết hạn, kể cả trạng thái chờ nhận khi túi đầy;
    bảng chợ tải lại khi kết nối lại, giữ phản hồi mới hơn và báo lỗi tải.
    Đã kiểm tra giao dịch và Socket.IO với PostgreSQL tách biệt, nhiều tab,
    yêu cầu lặp và túi đầy; giao diện được kiểm tra bằng dữ liệu giả lập.
  - [x] Đăng ký theo dõi chợ khi mở, đăng ký lại sau kết nối và hủy khi đóng;
    kiểm tra quyền truy cập, báo lỗi đăng ký và cho phép thử lại.
  - [x] Tự cập nhật bảng đang mở khi có đơn đăng bán.
  - [x] Tự cập nhật bảng đang mở khi có người mua.
  - [x] Tự cập nhật bảng đang mở khi đơn bị hủy.
  - [x] Tự cập nhật bảng đang mở khi đơn hết hạn, kể cả hoàn trả đang chờ
    do túi đầy.
    Người theo dõi có quyền nhận sự kiện rỗng sau commit và tải dữ liệu qua
    API; không gửi snapshot riêng. Đã kiểm thử Socket.IO/PostgreSQL tách biệt
    và trình duyệt giả lập, chưa kiểm thử kết hợp giao diện với máy chủ thực.
    Dữ liệu cùng phiên bản không được đồng bộ tức thời qua sự kiện game;
    Socket.IO hiện chỉ hỗ trợ một bản sao máy chủ. FB-01 vẫn chưa hoàn tất:
    còn kiểm tra xung đột lệnh đang chạy, mất sự kiện và tuyến Q10 thực tế.
  - [x] Thu thập tự thử lại tối đa một lần sau `STATE_CONFLICT`.
  - [x] Chế tạo tự thử lại tối đa một lần sau `STATE_CONFLICT`.
  - [x] Câu cá tự thử lại tối đa một lần sau `STATE_CONFLICT`.
    Ba thao tác giữ request ID, tải snapshot mới và chỉ thử lại khi phiên và
    cảnh không đổi, vị trí không lệch quá 0,05 đơn vị và phiên bản đã tăng.
    Máy chủ xác thực lại điều kiện; lỗi mạng và các lỗi xung đột khác không
    tự thử lại. Đã kiểm thử các nhánh an toàn bằng trình duyệt giả lập và
    idempotency qua API/PostgreSQL tách biệt, chưa chơi thử tuyến thực đầy đủ.
  - [x] Thử lại gieo hạt luống trại sau xung đột phiên bản.
  - [x] Thử lại tưới luống trại sau xung đột phiên bản.
  - [x] Thử lại thu hoạch luống trại sau xung đột phiên bản.
    Cùng giới hạn một lần, giữ request ID, phiên, cảnh và vị trí như trên;
    không thử lại nếu trạng thái gieo, tưới hoặc thời gian lớn của luống đổi.
    Máy chủ vẫn kiểm tra điều kiện và vật tư. Đã kiểm thử trình duyệt với API
    giả lập, cùng xác thực và yêu cầu lặp qua PostgreSQL tách biệt; chưa kiểm
    thử toàn tuyến thực tế, FB-01 vẫn mở.
  - [x] Thử lại gieo hạt nhà kính sau xung đột phiên bản.
  - [x] Thử lại tưới nhà kính sau xung đột phiên bản.
  - [x] Thử lại thu hoạch nhà kính sau xung đột phiên bản.
    Giữ request ID, thử lại tối đa một lần nếu phiên, cảnh, vị trí và trạng
    thái gieo/tưới/thời gian lớn của nhà kính không đổi. Máy chủ kiểm tra lại
    vật tư và điều kiện; lỗi được hiển thị. Đã kiểm thử giao diện giả lập và
    API/PostgreSQL tách biệt; chưa kiểm thử tuyến thực tế đầy đủ, FB-01 vẫn mở.
  - [x] Thử lại lấy nước thô sau xung đột phiên bản.
  - [x] Thử lại đun nước ở lửa trại sau xung đột phiên bản.
  - [x] Thử lại lấy mẫu nước bờ xa Q06 sau xung đột phiên bản.
  - [x] Thử lại đun mẫu nước Q06 sau xung đột phiên bản.
  - [x] Thử lại lọc nước sau xung đột phiên bản.
    Cùng giới hạn một lần, giữ request ID và kiểm tra phiên, cảnh, vị trí như
    trên. Máy chủ xác thực nhiệm vụ, vị trí, vật tư và sức chứa; không thử lại
    lỗi mạng. Đã kiểm thử giao diện giả lập, yêu cầu lặp và từ chối qua
    PostgreSQL tách biệt; chưa kiểm thử toàn tuyến thực tế, FB-01 vẫn mở.
  - [x] Thử lại chế tạo máy thu Q04 sau xung đột phiên bản.
  - [x] Thử lại chế tạo dây cầu Q06 sau xung đột phiên bản.
  - [x] Thử lại nấu bữa ăn cộng đồng Q10 sau xung đột phiên bản.
  - [x] Thử lại chế tạo bộ sửa chữa Q15 sau xung đột phiên bản.
  - [x] Thử lại luyện kim Q20 sau xung đột phiên bản.
    Cùng giới hạn một lần, giữ request ID và kiểm tra phiên, cảnh, vị trí.
    Máy chủ kiểm tra nhiệm vụ, nguyên liệu và sức chứa; các bước cốt truyện
    khác không tự thử lại theo thay đổi này. Đã kiểm thử giao diện giả lập
    và API/PostgreSQL tách biệt; chưa chơi hết tuyến thực tế, FB-01 vẫn mở.
  - [x] Thử lại dùng vật phẩm hồi máu sau xung đột phiên bản.
  - [x] Thử lại điều trị tại trạm y tế sau xung đột phiên bản.
  - [x] Thử lại nhận sản phẩm dân làng sau xung đột phiên bản.
  - [x] Thử lại nhận sản phẩm và công cụ của Duy sau xung đột phiên bản.
  - [x] Thử lại nhận thu hoạch và cuốc của Duy/An ở vườn trại hoặc bản địa.
    Giữ request ID, thử lại tối đa một lần khi phiên, cảnh, vị trí và dữ liệu
    ảnh hưởng đến thao tác còn phù hợp; nếu không thì báo xung đột. Máy chủ
    kiểm tra lại điều kiện và sức chứa. Đã kiểm thử giao
    diện giả lập và API/PostgreSQL tách biệt; FB-01 vẫn mở.
  - [x] Thử lại trang bị sau xung đột phiên bản.
  - [x] Thử lại tháo trang bị sau xung đột phiên bản.
  - [x] Thử lại gửi một hoặc toàn bộ vật phẩm vào trạm tiếp tế sau xung đột.
  - [x] Thử lại lấy một hoặc toàn bộ vật phẩm khỏi trạm tiếp tế sau xung đột.
  - [x] Thử lại nghỉ tại trại Q01 sau xung đột phiên bản.
    Giữ request ID, thử lại tối đa một lần khi phiên, cảnh, vị trí và dữ liệu
    liên quan còn phù hợp; máy chủ kiểm tra điều kiện và sức chứa. Đã kiểm thử
    giao diện giả lập và API/PostgreSQL tách biệt; FB-01 vẫn mở.
  - [x] Thử lại đưa hàng lên thuyền sau xung đột phiên bản.
  - [x] Thử lại lấy hàng khỏi thuyền sau xung đột phiên bản.
  - [x] Thử lại nhặt túi đồ bị rơi sau xung đột phiên bản.
  - [x] Thử lại nhận đồ thất lạc tại trại sau xung đột phiên bản.
  - [x] Thử lại đánh dấu nguồn nước Q02 sau xung đột phiên bản.
    Giữ request ID và thử lại tối đa một lần khi phiên, cảnh, vị trí và dữ liệu
    liên quan còn phù hợp; không thử lại thuyền đang ra khơi. Máy chủ xác thực
    điều kiện và sức chứa. Đã kiểm thử giao diện giả lập và API/PostgreSQL
    tách biệt; FB-01 vẫn mở.
  - [x] Thử lại mở túi cứu hộ Q01 sau xung đột phiên bản.
  - [x] Thử lại xây mái trú Q01 sau xung đột phiên bản.
  - [x] Thử lại đốt lửa trại Q01 sau xung đột phiên bản.
  - [x] Thử lại gom dụng cụ cứu hộ Q03 sau xung đột phiên bản.
  - [x] Thử lại chặt cây chắn đường cứu Linh Q03 sau xung đột phiên bản.
    Giữ request ID, thử lại tối đa một lần nếu phiên, cảnh, vị trí, tiến độ
    và điều kiện liên quan còn phù hợp; số lần chặt thay đổi thì dừng. Máy chủ
    kiểm tra lại nguyên liệu và điều kiện. Đã kiểm thử trình duyệt giả lập và
    API/PostgreSQL tách biệt; FB-01 vẫn mở.
  - [x] Thử lại chọn nền trại Q01 sau xung đột phiên bản.
  - [x] Thử lại quét tín hiệu Bắc, Đông và Tây Q03 sau xung đột phiên bản.
  - [x] Thử lại cứu Linh sau khi đã gom dụng cụ và chặt cây chắn.
  - [x] Thử lại chọn ưu tiên an toàn sau khi trao đổi với Linh.
    Giữ request ID, thử lại tối đa một lần nếu tiến độ và cờ nhiệm vụ chưa
    thay đổi; không ghi trùng tín hiệu đã quét. Máy chủ kiểm tra nhiệm vụ,
    cờ và vị trí. Đã kiểm thử trình duyệt giả lập và API/PostgreSQL tách biệt.
- [x] **FB-02 — Sửa thông báo điều kiện tiên quyết** (16): tìm đường dẫn tạo
  và dịch lỗi có `{{requirement}}`, tái hiện và sửa để hiện tên điều kiện
  hữu ích bằng tiếng Việt/Anh, kể cả khi thiếu hoặc không nhận diện được tham
  số; không hiển thị placeholder thô.
- [x] **FB-03 — Thông báo không làm xê dịch giao diện** (10): đưa lỗi tới
  vùng cố định hoặc toast có thể đọc và đóng; không làm dịch canvas/HUD,
  không che thao tác quan trọng, vẫn có thông báo cho công nghệ hỗ trợ.
- [ ] **FB-04 — Suối và cầu** (1, 4, 11): khảo sát vị trí, hình dạng, độ cao
  và va chạm thực tế của suối/cầu; xác định chỗ qua hợp lý, sửa mô hình/cầu
  sai và ngăn xuyên phần cầu có vật cản nhưng vẫn cho đi trên mặt cầu. Thống
  nhất cách vượt nước với thiết kế; cập nhật điều hướng và xác thực máy chủ
  nếu thay đổi luật di chuyển, không chặn tuyến nhiệm vụ.
  - [x] Thêm catalog ba điểm vượt suối/cầu dùng chung máy chủ–máy khách và test
    nhận diện theo vị trí/cấu trúc. Quy tắc vật lý 3D/live vẫn mở.
- [x] **FB-05 — Bè không đi trên đất** (17): tái hiện và sửa giới hạn di
  chuyển của bè ở cả máy khách và máy chủ; kiểm tra lên/xuống bè, ranh giới
  bờ, kết nối lại và lối thoát an toàn cho bản lưu cũ.
  Mặt đầm và đáy được căn với vùng bè, có khoảng đệm cho thân bè; dời 13 cây
  ra bờ nhưng giữ ID tài nguyên. Đi bộ qua nước và kết nối ra biển vẫn thuộc
  FB-04/FB-15, không phải vật lý nước đầy đủ.

### Ưu tiên 2 — Thao tác và thông tin

- [x] **FB-06 — Tiến trình chế tạo và thu thập** (5, 6): khảo sát thanh thu
  thập hiện tại và làm rõ thời gian còn lại. Bổ sung tiến trình chế tạo:
  công thức thường khoảng 1 giây, công thức khó hơn vài giây đến 10 giây.
  Quy định rõ hủy, di chuyển, thiếu vật liệu, lỗi/kết nối lại và việc chỉ báo
  thành công sau xác nhận máy chủ; không cho nhân đôi vật phẩm. Kiểm tra cả
  thao tác bàn phím, chuột và khả năng đọc trạng thái.
  - [x] Hiển thị thời gian còn lại khi thu thập và chế tạo. Công thức thường
    mất 1 giây, công cụ 3 giây, công thức khó tối đa 10 giây; có thể hủy
    trước khi gửi, di chuyển cũng hủy. Thời gian là hiệu ứng máy khách, không
    phải giới hạn chống gian lận; máy chủ vẫn kiểm tra nguyên liệu, vị trí,
    phiên bản và chỉ ghi vật phẩm sau khi nhận lệnh.
- [x] **FB-07 — Hai tab hành trang** (8): tách **Nhân vật** và **Chế tạo**,
  giữ đầy đủ trang bị, vật phẩm, điều kiện và thao tác hiện có; bố cục gọn,
  giảm cuộn mà vẫn dùng được với bàn phím và ở kích thước màn hình nhỏ.
- [x] **FB-08 — Bảng công trình** (9): bổ sung icon và phím tắt không xung
  đột, hiển thị công trình khả dụng, nguyên liệu, điều kiện và vị trí xây;
  sử dụng lại quy tắc xác thực xây dựng hiện có.
- [x] **FB-09 — Tách thao tác người chơi/NPC** (13): tách hai tab, giữ tạm
  dừng, tiếp tục, thu hồi, sản phẩm và lý do chờ. Giải thích công cụ được cho
  mượn, số đang sở hữu/đang dùng và cách chế tạo thêm; kiểm tra việc cho mượn,
  hoàn trả và túi đầy, không tự tạo thêm công cụ miễn phí.
  - [x] Hai tab hỗ trợ bàn phím, số công cụ và hướng dẫn chế tạo, hoàn trả.
    Sau khi mở việc tương ứng, có thể chế thêm rìu, cuốc đá hoặc cuốc làm vườn
    bằng nguyên liệu; công cụ không thuộc việc NPC vẫn giữ quy tắc cũ.
- [x] **FB-10 — Hướng dẫn hồi máu** (19): kiểm tra thời điểm mở khóa và cách
  nhận/chế tạo/sử dụng vật phẩm hồi máu hoặc điều trị tại trạm. Làm rõ trong
  HUD hoặc hướng dẫn phù hợp tiến độ; kiểm tra thiếu vật tư, đầy máu và lưu
  trạng thái. Khảo sát nhu cầu trước khi thêm cơ chế tự hồi mới.
- [x] **FB-11 — Tên đối tượng gần người chơi** (2): hiện tên cây, công trình,
  nhân vật và các đối tượng phù hợp khi đến gần; có một nút bật/tắt chung.
  Quy định khoảng cách và cách tránh chồng chữ/che mục tiêu; kiểm tra hiệu
  năng, bàn phím và tính dễ đọc.
- [x] **FB-12 — Dấu mục tiêu `?`** (14): thay tia sáng bằng icon xuất hiện
  khi đến gần; vẫn phân biệt mục tiêu khả dụng, vị trí tương tác và hướng dẫn
  đến nơi, không làm mất khả năng tìm nhiệm vụ ở xa. Kiểm tra các trạng thái
  bị che, hoàn thành và lựa chọn tương tác.

### Ưu tiên 3 — Thế giới và nội dung

- [x] **FB-13 — Tỷ lệ mô hình** (3): đối chiếu kích thước nhân vật với lều,
  công trình, cây và động vật trong cảnh; điều chỉnh tỷ lệ và vị trí phù hợp.
  Rà soát va chạm, điểm tương tác, đường đi và camera sau thay đổi; kiểm tra
  bằng cảnh 3D tại nhiều vị trí.
  - [x] Mái trú Q01: chỉnh kích thước mái và ổ ngủ so với nhân vật, dời mái
    để tránh chồng Linh, cập nhật va chạm và đồng bộ vị trí tương tác hai phía.
    Đã kiểm tra cảnh trại Tây, di chuyển và nghỉ ở cả năm trại bằng trình duyệt
    với dữ liệu giả, tự tìm đường ở trại Trung tâm và thoát khỏi vị trí lưu
    nằm trong mái trú. Kiểm thử máy chủ xác nhận lệnh nghỉ trong tầm; chưa
    thay thế chơi thử với máy chủ thực.
  - [x] Đo tỷ lệ các nhóm công trình, tài nguyên, cây và động vật trong cảnh;
    chỉnh kích thước các bàn, nhà kính và bè. Va chạm nhà kính và lối đến
    điểm tương tác đã được kiểm tra; một số công trình vẫn dùng mô hình nguyên mẫu.
- [ ] **FB-14 — Mô hình và hoạt ảnh động vật** (12): kiểm kê động vật tĩnh,
  tìm và chọn mô hình/hoạt ảnh thay thế phù hợp, bao gồm gấu; kiểm tra giấy
  phép và nguồn asset trước khi dùng. Giữ đúng kích thước, hướng, trạng thái
  chiến đấu/cảnh báo và hiệu năng; kiểm tra hoạt ảnh trong game.
- [ ] **FB-15 — Hồ thông biển và tuyến cứu An** (17, 18): thiết kế lại hồ,
  kết nối mặt nước tới biển và kéo dài khoảng cách các điểm cứu hộ Q14.
  Phối hợp với FB-05 về phạm vi bè; kiểm tra bản đồ, địa hình, đường đi, mốc
  nhiệm vụ, bản lưu cũ và việc người chơi có thể hoàn thành cả hai lựa chọn.
- [ ] **FB-16 — Đa dạng cây trồng** (15): thiết kế 3–5 loại cây có thời gian
  lớn và thu hoạch khác nhau, nguồn hạt có thể tiếp cận/tái tạo, cùng tín hiệu
  hoặc hoạt ảnh khi chín. Xác định sản lượng, lưu trạng thái và tương thích
  vườn/Q07/Q10/EX05/EX09 trước khi triển khai; không khóa tiến trình bản lưu cũ.
  - [x] Thêm tín hiệu sáng chuyển động khi cây đã tưới chín ở vườn trại,
    vườn bản địa và nhà kính; tín hiệu tắt sau thu hoạch. Các loại cây,
    thời gian sinh trưởng và nguồn hạt đa dạng vẫn chưa hoàn thành.
  - [x] Thêm catalog 4 mùa vụ dùng chung máy chủ–máy khách, kèm thời gian,
    hạt và sản lượng mẫu; đã kiểm thử đồng bộ và nhãn song ngữ. Lưu lựa chọn
    cây riêng cho từng luống vẫn chưa hoàn thành.

## Kiểm thử và nghiệm thu

- FB-05/06/13: kiểm thử đơn vị, các nhánh Q14 qua trình duyệt và
  PostgreSQL tách biệt, hủy/chế tạo/lỗi với API giả, kích thước nhóm mô hình
  và đường đến nhà kính trong cảnh giả. Kiểm tra mái trú tại năm trại.
  Đây chưa phải kiểm thử toàn bộ hành trình và mọi góc camera/thiết bị.
- FB-09 và tín hiệu cây chín FB-16: unit test máy khách và dịch vụ, kiểm thử
  trình duyệt với dữ liệu giả cho chuyển tab, giao/trả và chế thêm rìu, cùng
  hoạt ảnh chín/thu hoạch. Kiểm thử PostgreSQL tách biệt bao phủ lưu, tạm dừng,
  trả công cụ và túi đầy. Chưa chơi lại toàn bộ Q10 bằng trình duyệt và máy chủ
  thực sau thay đổi.
- FB-02/03/07/08/10: kiểm thử máy khách và build/lint; kiểm tra trình duyệt với
  trạng thái giả ở màn hình desktop và 375px, gồm thông báo lỗi, tải lại/đóng,
  chuyển tab bằng bàn phím, bảng công trình và hướng dẫn hồi máu. Bảng công
  trình dùng lại hành động hiện có; đã kiểm tra lệnh xây bằng dữ liệu giả.
  Hồi máu được kiểm thử lại
  bằng dịch vụ và PostgreSQL tách biệt, bao gồm lưu trạng thái và lệnh lặp.
  Chưa thay thế chơi thử đầy đủ bằng máy chủ thực.
- FB-12: dấu `?` và vòng tương tác hiện trong bán kính 16 m, giữ màu theo loại
  và đường dẫn từ xa; đã kiểm tra ngưỡng bằng unit test và cảnh Q01 giả ở
  khoảng cách 6 m/18 m. Dấu được vẽ phía trước vật cản để tránh bị che; cần
  tiếp tục chơi thử các tuyến đầy đủ với máy chủ thực.
- FB-11: tên đối tượng gần trong bán kính 10 m, tối đa bốn nhãn tránh chồng
  và dấu mục tiêu; có nút và phím N, ghi nhớ lựa chọn. Đã kiểm thử bộ lọc
  và cảnh giả lập với cây, NPC, công trình, đổi ngôn ngữ, màn hình 375 px và
  bật/tắt sau tải lại. Mẫu đo cùng cảnh trại giả lập: tắt/bật tên đều khoảng
  120 FPS, p95 lần lượt 9,3/9,1 ms; đây không phải kiểm thử thiết bị yếu.
  Cần tiếp tục chơi thử với máy chủ thực.

- Mỗi task cần unit test cho logic mới và component/integration test cho trạng
  thái, lỗi và tính tương thích liên quan; sửa đồng bộ frontend/backend khi
  thay đổi luật do máy chủ quyết định.
- Dùng database test tách biệt cho kiểm thử có ghi dữ liệu. Kiểm tra cạnh tranh,
  lệnh lặp, mất mạng, kết nối lại và nhiều tab cho FB-01/FB-06.
- Chạy E2E trình duyệt với máy chủ test cho các tuyến bị ảnh hưởng: qua
  suối/cầu Q06, giao Duy và thu thập đồng thời ở cấp 10, cứu An Q14, chế tạo,
  hồi máu và các thay đổi giao diện.
- Chơi thử cảnh 3D để kiểm tra va chạm, tỷ lệ, camera, nhãn, icon và hoạt ảnh;
  tự động hóa logic không thay thế đánh giá trực quan. Đo hiệu năng trước/sau
  với thay đổi nhiều mô hình hoặc nhãn.
- Cập nhật tài liệu và đánh dấu từng task sau khi có kết quả; ghi rõ những
  phần chưa kiểm thử trên trình duyệt hoặc dữ liệu thực.
