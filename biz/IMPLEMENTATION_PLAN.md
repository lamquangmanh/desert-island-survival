# Kế hoạch triển khai — Đảo Survival MVP 1

## 1. Mục tiêu và tài liệu chuẩn

Cung cấp một MVP sinh tồn trên đảo trực tuyến, chạy trên trình duyệt, từ cấp
đảo 1 đến cấp 30. Đây là kế hoạch thực hiện, không phải thay đổi luật chơi.
Khi các chi tiết triển khai mâu thuẫn, đối chiếu với:

- [MVP.md](./MVP.md) về phạm vi và tiêu chí nghiệm thu.
- [TECHNICAL.md](./TECHNICAL.md) về công nghệ, kiến trúc và triển khai.
- [GAME_LOGIC.md](./GAME_LOGIC.md) về các quy tắc chơi và lưu trạng thái có thẩm quyền.
- [QUESTS_MVP.md](./QUESTS_MVP.md) về mục tiêu Q01–Q30 và các phương án khôi phục.
- [ASSET_CATALOG.md](./ASSET_CATALOG.md) về vai trò, nguồn và giấy phép của mô hình.

Bản phát hành đầu tiên nhắm tới trình duyệt trên máy tính. Bản này bao gồm đảo
riêng cho mỗi người chơi, các tính năng xã hội và bến cảng/chợ an toàn ở cấp 30.
Chiến đấu giữa người chơi, đột kích đảo, chinh phục và cấp 31–50 được xác định
rõ là ngoài phạm vi.

## Mốc hiện tại

- **Mở rộng đảo — đang thực hiện:** khu vực có thể đi bộ hiện rộng khoảng
  3.90 lần bản đồ cũ trên lưới 2 m; 318 điểm tài nguyên cũ giữ nguyên ID,
  trong đó 13 cây gần đầm được dời ra bờ, còn 300 điểm mới nằm trong khu vực mở
  rộng. Các khu vực đổ bộ hiện
  có và hành lang hành trình trên biển vẫn có thể tiếp cận. Một hồ nông có cá,
  cần câu chế tạo được, nguồn cá tái tạo và việc nấu ăn tạo thành vòng lặp câu
  cá ban đầu có thể chơi được. Các mốc tùy chọn EX01–EX03 và cả hai lựa chọn
  của EX03 được máy chủ xác thực. Kiểm thử đơn vị bao phủ sức chứa, thử lại,
  tài nguyên cũ, khoảng thông thoáng và tuyến đường của hành trình; vẫn cần
  chơi thử toàn bộ bằng trình duyệt/phía máy chủ. Có thể câu cá ở hồ và bờ biển,
  với các nguồn cá tái tạo riêng biệt. Một con suối nông mang tính trực quan
  nối hồ với điểm nước ngọt hiện có. EX04 và EX05 có các vòng lặp hỗ trợ ban
  đầu do máy chủ quyết định: Duy thu thập gỗ hoặc đá, còn Duy hoặc An có thể
  chăm sóc luống vườn hiện có bằng công cụ, hạt giống và nước được cho mượn.
  Công cụ và thành phẩm được giữ lại nếu ba lô đầy, và các công việc Duy được
  giao trước đây tạm dừng khi anh ấy đang bận. NPC sử dụng điều hướng và hoạt
  ảnh làm việc, nhưng vẫn cần chơi thử bằng trình duyệt/phía máy chủ và xác thực
  thời gian. EX09 có vòng lặp trồng vườn bản địa ban đầu với hai địa điểm có
  thể chọn, di chuyển và gieo trồng theo thời gian hoạt động, hạt giống có thể
  khôi phục và phần thưởng một lần; khả năng lưu trạng thái với phía máy chủ thực
  đã được kiểm thử, nhưng vẫn cần chơi thử toàn bộ phần hình ảnh. HUD hiện
  hiển thị sức khỏe và thể lực được lưu, còn vật phẩm hồi phục có thể hồi sức
  khỏe. Chạy tiêu hao thể lực được máy chủ xác thực, đi bộ hoặc nghỉ ngơi khi
  đang hoạt động giúp hồi thể lực, và người chơi kiệt sức sẽ chậm lại thành
  đi bộ. Một con thỏ và một con chim có hoạt ảnh gần hồ, chỉ làm sinh vật
  trang trí. Bố cục sơ bộ của hang phía tây có hai phòng đi được, lối vào,
  tường và một điểm quặng sắt nông. Tường đá, nền, các khối đá và mái được
  dựng riêng theo bố cục hiện có; mái được ẩn và các bức tường che camera mờ
  đi để dễ quan sát. Nền hang có ánh sáng riêng và nhận ánh sáng từ đèn thám
  hiểm khi được trang bị; vẫn cần chơi thử toàn bộ bằng trình duyệt/phía máy
  chủ thực.
  EX07 có đèn chế tạo được, hai điểm đánh dấu trong hang và các ghi chú được
  bảo vệ, còn EX10 có các mốc được máy chủ xác thực, điểm đánh dấu bên hồ và
  một cuốn nhật ký có thể đọc. EX06 hiện kết nối cảnh báo, quan sát an toàn,
  rút lui hoặc tự vệ, khảo sát quặng sắt nông và phần thưởng báo cáo một lần
  với một con gấu hang do máy chủ quyết định. Gấu cảnh báo, truy đuổi và báo
  trước đòn gây sát thương; tầm đánh của vũ khí, thể lực và thời gian hồi được
  xác thực. Bán kính tấn công của gấu là 4 đơn vị; lợn rừng chưa được kích hoạt
  có bán kính 3,6 đơn vị. Vòng cảnh báo của gấu khớp tầm đánh mới.
  Đã triển khai trạng thái mất khả năng hành động, hồi phục theo thời
  gian hoạt động, vật phẩm rơi và nhận lại tại nơi lưu giữ đồ thất lạc. Máy
  chủ tạm dừng cập nhật động vật hoang dã khi không có phiên hoạt động nào ở
  gần và loại bỏ trùng lặp giữa nhiều tab. Cả hai lựa chọn EX06 đều có kiểm
  thử dịch vụ tự động; tuyến rút lui và việc lưu trạng thái EX07 có kiểm thử
  tích hợp với phía máy chủ thực, còn kiểm thử Socket.IO thực bao phủ sát thương,
  nhiều tab và việc tạm dừng khi không hoạt động. Bản xem trước trình duyệt
  dùng dữ liệu giả xác nhận gấu và lời nhắc quan sát được hiển thị, nhưng vẫn
  cần chơi thử toàn bộ bằng trình duyệt/phía máy chủ. **Triển khai EX08 — đã
  xong:** nhiệm vụ mở sau EX06: Duy giải thích cảnh báo, người chơi có thể đi
  đường vòng nông hoặc đánh một đòn tự vệ, và việc báo cáo cấp vật liệu thông
  thường cùng một tuyến đường trên bản đồ. Hạ gấu ở nhánh tự vệ có thể tùy chọn
  nhận một tấm da được lưu lâu dài, dùng cho công thức áo ấm thay thế. Cả hai
  nhánh và việc lưu trạng thái đều có kiểm thử tự động; vẫn cần chơi thử toàn
  bộ EX08 bằng trình duyệt/phía máy chủ. Gấu hang hiện tìm đường vòng qua các bộ
  va chạm của tường hang khi truy đuổi và quay về, không đuổi ra ngoài lãnh
  thổ; các chướng ngại vật khác trong thế giới chưa được tính đến. Né tránh
  và các động vật hoang dã tự vệ khác vẫn chưa được triển khai.

### Mở rộng đảo: công việc còn lại

Các mục sau theo dõi phần còn thiếu so với bản mở rộng đã được phê duyệt trong
`MVP.md`; một mốc đã triển khai không đồng nghĩa đã hoàn thành chơi thử.

- [x] Xử lý phản hồi chơi thử đến cấp 14 và Q15 theo
      [danh sách phản hồi và task](./USER_FEEDBACK_2026-12-13.md): ưu tiên
      đồng bộ trạng thái, lỗi hiển thị, suối/cầu và bè; sau đó cải thiện thao
      tác, thông tin, thế giới và nội dung. Theo dõi nghiệm thu từng task trong
      tài liệu đó; chưa đánh dấu toàn bộ khi còn mục chưa hoàn thành.
  - [x] Sửa retry hủy ký quỹ để không tự hoàn trả khi dữ liệu escrow đã đổi;
    xác thực runtime PostgreSQL/PORT/rate limit; giữ tương thích snapshot động vật
    cũ có boar, xác nhận guard hạ thủy/cấp và trạng thái bè không nhân đôi.
  - [x] Chặn đi bộ vào Đầm Xanh trong Q14 khi chưa lên bè; bè ngoài vùng Đầm
    Xanh và chuyển trạng thái đứng yên/lên bờ đều có guard máy chủ.
- [x] Đồng bộ vị trí cảnh và HUD khi heartbeat trả về vị trí mới trong lúc
      cảnh đang tải; đã kiểm tra trình duyệt với phản hồi được điều khiển.
- [x] Tìm đường đến vùng tương tác có thể tiếp cận thay vì chỉ tâm mục tiêu;
      kiểm tra đường bị chặn và di chuyển tới mái trú ở cả năm trại.
- [x] Nhận diện mục tiêu đã ở trong tầm mà không yêu cầu tìm đường tới tâm
      bị vật cản che; đã kiểm tra bằng kiểm thử điều hướng. Các trường hợp
      tìm đường khác và chơi thử tuyến thực vẫn cần tiếp tục.
- [x] Không để phản hồi tải lại sau lỗi xung đột, tải thủ công hoặc giao dịch
      chợ ghi đè snapshot mới hơn; đã kiểm tra hai trường hợp đầu với phản hồi
      đến sai thứ tự trên trình duyệt giả lập.
- [x] Tải lại snapshot khi Socket.IO kết nối lại, giữ phiên bản mới hơn và báo
      lỗi tải lại; đã kiểm tra kết nối giả lập, chưa thay thế thử máy chủ thực.
- [x] Báo rõ khi máy chủ không xác nhận lệnh di chuyển thay vì bỏ qua lỗi;
      đã kiểm tra thông báo với phản hồi Socket.IO giả lập. Chưa xử lý mọi
      trường hợp mất kết nối hoặc tự đồng bộ vị trí.
- [x] Hiện riêng trạng thái kết nối thời gian thực và trạng thái API, có bản
      dịch Việt/Anh; đã kiểm tra ngắt, kết nối lại và hiển thị trên màn hình nhỏ.
- [x] Khi quay lại tab, tải trạng thái mới bằng yêu cầu đọc và không thêm
      heartbeat; đã kiểm tra giữ phiên bản mới và báo lỗi bằng trình duyệt giả.
- [x] Không áp dụng kết quả hay lỗi heartbeat đến sau khi đăng xuất; đã kiểm
      tra cả phản hồi thành công và thất bại đến trễ trên trình duyệt giả.
- [x] Bỏ qua trạng thái và lỗi tải ban đầu hoặc sau đăng nhập của phiên cũ;
      cho phép đăng xuất ngay cả khi tải ban đầu chưa trả lời.
- [x] Bảo vệ trạng thái tải lại thủ công và sau giao dịch trước phản hồi của
      phiên cũ; không xóa lỗi mới khi phản hồi cũ kết thúc.
- [x] Bỏ qua lỗi hoạt động động vật đã hết hiệu lực sau khi rời cảnh hoặc đổi
      phiên; vẫn hiển thị lỗi yêu cầu đang hoạt động. Ba mục trên đã kiểm tra
      trình duyệt với API/Socket.IO giả lập; FB-01 vẫn chưa hoàn tất.
- [x] Phát snapshot đã lưu sau lệnh game và heartbeat tới các kết nối của
      cùng tài khoản; máy khách tự áp dụng phiên bản mới hơn, bỏ qua sự kiện
      cũ/bằng và bảo vệ tải ban đầu khỏi dữ liệu đến sai thứ tự.
      Đã kiểm thử hai tab trình duyệt với máy chủ và PostgreSQL tách biệt,
      Socket.IO thực và trình duyệt giả lập.
- [x] Đồng bộ hành trang và bảng chợ khi đăng bán hoặc bán cho NPC, sau khi
      giao dịch được lưu; không phát lại khi lệnh lỗi hoặc trùng request ID.
- [x] Đồng bộ người mua và người bán khi mua hoặc hủy đơn; snapshot dùng vị
      trí đang di chuyển, không chỉ vị trí cũ đã lưu.
- [x] Đồng bộ hoàn trả hết hạn và trạng thái chờ khi túi đầy; tự tải lại bảng
      chợ khi kết nối lại và không để phản hồi cũ ghi đè mới. Đã kiểm thử
      Socket.IO/PostgreSQL tách biệt và giao diện giả lập.
- [x] Đăng ký theo dõi bảng chợ khi mở, đăng ký lại sau kết nối và hủy khi
      đóng; kiểm tra quyền mở chợ, báo lỗi đăng ký và cho phép thử lại.
- [x] Tự tải lại bảng của người đang theo dõi khi có đơn đăng bán.
- [x] Tự tải lại bảng của người đang theo dõi khi có người mua.
- [x] Tự tải lại bảng của người đang theo dõi khi đơn bị hủy.
- [x] Tự tải lại bảng của người đang theo dõi khi đơn hết hạn, kể cả khi
      hoàn trả đang chờ do túi đầy.
      Sự kiện công khai chỉ chứa payload rỗng và phát sau commit; dữ liệu vẫn
      tải qua API có kiểm tra quyền. Đã kiểm thử Socket.IO/PostgreSQL tách biệt
      và giao diện với API giả lập, chưa kiểm thử kết hợp giao diện với máy
      chủ thực; Socket.IO hiện chỉ hỗ trợ một bản sao máy chủ. FB-01 vẫn mở.
- [x] Thử lại thu thập một lần khi gặp `STATE_CONFLICT` và đủ điều kiện an toàn.
- [x] Thử lại chế tạo một lần khi gặp `STATE_CONFLICT` và đủ điều kiện an toàn.
- [x] Thử lại câu cá một lần khi gặp `STATE_CONFLICT` và đủ điều kiện an toàn.
      Ba thao tác tải snapshot mới, giữ request ID và chỉ thử lại nếu phiên,
      cảnh và vị trí còn hợp lệ; máy chủ kiểm tra lại điều kiện. Không tự thử
      lại lỗi mạng hoặc xung đột khác. Đã kiểm thử trình duyệt giả lập và API
      với PostgreSQL tách biệt; chưa kiểm thử toàn tuyến trên máy chủ thực.
- [x] Thử lại gieo hạt ở luống trại khi xung đột phiên bản.
- [x] Thử lại tưới luống trại khi xung đột phiên bản.
- [x] Thử lại thu hoạch luống trại khi xung đột phiên bản.
      Các lệnh giữ request ID và chỉ thử lại tối đa một lần khi phiên, cảnh,
      vị trí và trạng thái luống còn phù hợp; nếu trạng thái luống thay đổi thì
      báo xung đột thay vì thử lại. Đã kiểm thử giao diện với API giả lập và
      xác thực/idempotency qua API với PostgreSQL tách biệt; FB-01 vẫn mở.
- [x] Thử lại gieo hạt trong nhà kính khi xung đột phiên bản.
- [x] Thử lại tưới nhà kính khi xung đột phiên bản.
- [x] Thử lại thu hoạch nhà kính khi xung đột phiên bản.
      Giữ request ID, thử lại tối đa một lần và dừng nếu trạng thái nhà kính,
      phiên, cảnh hoặc vị trí thay đổi. Máy chủ xác thực lại; lỗi và xung đột
      tiếp theo được thông báo. Đã kiểm thử trình duyệt giả lập và API với
      PostgreSQL tách biệt; FB-01 và kiểm thử toàn tuyến thực tế vẫn còn mở.
- [x] Thử lại lấy nước thô khi xung đột phiên bản.
- [x] Thử lại đun nước ở lửa trại khi xung đột phiên bản.
- [x] Thử lại lấy mẫu nước bờ xa Q06 khi xung đột phiên bản.
- [x] Thử lại đun mẫu nước Q06 khi xung đột phiên bản.
- [x] Thử lại lọc nước khi xung đột phiên bản.
      Chỉ thử lại một lần với cùng request ID khi phiên, cảnh và vị trí còn
      hợp lệ; máy chủ kiểm tra lại nhiệm vụ, vật tư và điều kiện khác. Đã kiểm
      thử trình duyệt với API giả lập và API/PostgreSQL tách biệt, chưa chơi
      toàn tuyến thực tế; FB-01 vẫn mở.
- [x] Thử lại chế tạo máy thu Q04 khi xung đột phiên bản.
- [x] Thử lại chế tạo dây cầu Q06 khi xung đột phiên bản.
- [x] Thử lại nấu bữa ăn cộng đồng Q10 khi xung đột phiên bản.
- [x] Thử lại chế tạo bộ sửa chữa Q15 khi xung đột phiên bản.
- [x] Thử lại luyện kim Q20 khi xung đột phiên bản.
      Giữ request ID, thử lại tối đa một lần khi phiên, cảnh và vị trí còn hợp
      lệ. Máy chủ xác thực lại nhiệm vụ, vật tư và sức chứa; các bước cốt
      truyện khác không tự thử lại theo thay đổi này. Đã kiểm thử trình duyệt
      giả lập và API/PostgreSQL tách biệt; FB-01 vẫn mở.
- [x] Thử lại dùng vật phẩm hồi máu khi xung đột phiên bản.
- [x] Thử lại điều trị tại trạm y tế khi xung đột phiên bản.
- [x] Thử lại nhận sản phẩm dân làng khi xung đột phiên bản.
- [x] Thử lại nhận sản phẩm và công cụ của Duy khi xung đột phiên bản.
- [x] Thử lại nhận thu hoạch và cuốc của Duy/An ở vườn trại hoặc vườn bản địa.
      Chỉ thử lại tối đa một lần với cùng request ID khi phiên, cảnh, vị trí và
      dữ liệu ảnh hưởng đến thao tác còn phù hợp; nếu không thì báo xung đột.
      Máy chủ xác thực lại điều kiện và sức chứa. Đã kiểm
      thử trình duyệt với API giả lập và API/PostgreSQL tách biệt; chưa chơi
      thử toàn tuyến với máy chủ thực, FB-01 vẫn mở.
- [x] Thử lại trang bị khi xung đột phiên bản.
- [x] Thử lại tháo trang bị khi xung đột phiên bản.
- [x] Thử lại gửi một hoặc toàn bộ vật phẩm vào trạm tiếp tế khi xung đột.
- [x] Thử lại lấy một hoặc toàn bộ vật phẩm khỏi trạm tiếp tế khi xung đột.
- [x] Thử lại nghỉ tại trại Q01 khi xung đột phiên bản.
      Giữ request ID, thử lại tối đa một lần khi phiên, cảnh, vị trí và dữ liệu
      ảnh hưởng đến thao tác còn phù hợp; máy chủ kiểm tra lại điều kiện và sức
      chứa. Đã kiểm thử trình duyệt với API giả lập và API/PostgreSQL tách biệt;
      chưa chơi thử toàn tuyến với máy chủ thực, FB-01 vẫn mở.
- [x] Thử lại đưa một hoặc toàn bộ vật phẩm lên thuyền hàng khi xung đột.
- [x] Thử lại lấy một hoặc toàn bộ vật phẩm khỏi thuyền hàng khi xung đột.
- [x] Thử lại nhặt túi đồ bị rơi khi xung đột phiên bản.
- [x] Thử lại nhận đồ thất lạc tại trại khi xung đột phiên bản.
- [x] Thử lại đánh dấu nguồn nước Q02 khi xung đột phiên bản.
      Giữ request ID và chỉ thử lại một lần khi phiên, cảnh, vị trí và dữ liệu
      ảnh hưởng đến thao tác còn phù hợp. Nút lái chuyến biển được thử lại
      một lần nếu pha, vị trí và lần lái cuối không đổi; lệnh giữ phím không
      thử lại để tránh di chuyển sau khi người chơi đã nhả phím.
      Máy chủ kiểm tra lại điều kiện và sức chứa. Đã kiểm thử trình duyệt với
      API giả lập và API/PostgreSQL tách biệt; FB-01 vẫn mở và chưa chơi thử
      toàn tuyến với máy chủ thực.
- [x] Thử lại mở túi cứu hộ Q01 khi xung đột phiên bản.
- [x] Thử lại xây mái trú Q01 khi xung đột phiên bản.
- [x] Thử lại đốt lửa trại Q01 khi xung đột phiên bản.
- [x] Thử lại gom dụng cụ cứu hộ Q03 khi xung đột phiên bản.
- [x] Thử lại chặt cây chắn đường cứu Linh Q03 khi xung đột phiên bản.
      Giữ request ID và chỉ thử lại một lần khi phiên, cảnh, vị trí, tiến độ
      và điều kiện liên quan còn phù hợp; không lặp nhát chặt nếu số lần đã
      thay đổi. Máy chủ xác thực lại nguyên liệu và điều kiện. Đã kiểm thử
      trình duyệt giả lập và API/PostgreSQL tách biệt; FB-01 vẫn mở, chưa
      chơi thử toàn tuyến với máy chủ thực.
- [x] Thử lại chọn nền trại Q01 khi xung đột phiên bản.
- [x] Thử lại quét ba tín hiệu Q03 khi xung đột phiên bản.
- [x] Thử lại cứu Linh sau khi hoàn thành dụng cụ và cây chắn.
- [x] Thử lại chọn ưu tiên an toàn khi trao đổi với Linh.
      Chỉ thử lại một lần với cùng request ID khi tiến độ và các cờ nhiệm vụ
      chưa thay đổi; quét tín hiệu không lặp nếu mục tiêu đã được ghi nhận.
      Máy chủ xác thực lại nhiệm vụ, cờ và vị trí. Đã kiểm thử trình duyệt
      giả lập và API/PostgreSQL tách biệt; FB-01 vẫn mở.
- [x] Hoàn thành FB-02, FB-03, FB-07, FB-08 và FB-10: dịch lỗi điều kiện,
      thông báo cố định, hai tab hành trang, bảng công trình và hướng dẫn hồi máu. Đã kiểm thử
      máy khách, trình duyệt với dữ liệu giả và hồi máu qua PostgreSQL tách biệt;
      vẫn cần chơi thử các tuyến đầy đủ bằng máy chủ thực.
- [x] Hiện thời gian còn lại khi thu thập và số công cụ trong túi, trên tay,
      đang được Duy/An giữ trong bảng thao tác.
- [x] Hoàn thành FB-06: tiến trình chế tạo 1–10 giây ở máy khách, cho hủy và
      hủy khi di chuyển; máy chủ xác thực khi nhận lệnh. Đã kiểm tra hủy,
      lỗi và xác nhận trong trình duyệt.
- [x] Hoàn thành FB-05: mặt nước/đáy đầm bao trọn vùng di chuyển của bè;
      giữ ID 13 cây được dời khỏi đầm và kiểm thử hai nhánh Q14, tải lại và
      lên/xuống bè với máy chủ/PostgreSQL tách biệt. Đi bộ qua nước và thông
      đầm ra biển vẫn thuộc FB-04/FB-15.
- [x] Rà soát tỷ lệ FB-13: điều chỉnh các bàn công trình, nhà kính và bè; đo
      các nhóm cây, tài nguyên, động vật và công trình so với nhân vật. Đã
      kiểm tra điều hướng đến nhà kính và mái trú ở năm trại; các mô hình
      nguyên mẫu và việc chơi thử mọi góc nhìn vẫn còn giới hạn.
- [x] Hoàn thành FB-09: tách tab thao tác nhân vật/NPC, giữ điều khiển việc và
      hiển thị công cụ; cho chế thêm công cụ phù hợp sau khi mở việc. Đã kiểm
      thử máy khách, dịch vụ, trình duyệt giả và PostgreSQL tách biệt; chưa
      chơi lại toàn bộ Q10 qua trình duyệt với máy chủ thực.
- [x] Thêm tín hiệu chuyển động cho cây chín ở vườn trại, vườn bản địa và
      nhà kính; đã kiểm tra ngưỡng và cảnh trình duyệt giả. FB-16 vẫn mở cho
      các loại cây, thời gian sinh trưởng và nguồn hạt đa dạng.
  - [x] Thêm catalog 4 mùa vụ dùng chung máy chủ–máy khách: cà rốt, ngô,
    thảo dược và nhà kính, kèm thời gian và sản lượng mẫu; đã kiểm tra đồng bộ
    dữ liệu và nhãn Việt/Anh. Lưu kiểu cây riêng vẫn chưa thực thi.
- [x] Chỉnh tỷ lệ mái trú Q01 và ổ ngủ, vị trí cạnh Linh và va chạm; đồng bộ
      điểm tương tác máy khách/máy chủ. Đã kiểm tra cảnh Tây, di chuyển và nghỉ
      với dữ liệu giả ở năm trại, tự tìm đường ở trại Trung tâm, thoát khỏi
      vùng va chạm từ bản lưu cũ và kiểm thử lệnh nghỉ máy chủ. Đây là phần đầu
      của lượt rà soát FB-13.
- [x] Thay tia mục tiêu bằng dấu `?` và vòng tương tác ở gần (FB-12); giữ
      chỉ đường từ xa và phân biệt màu. Đã kiểm tra ngưỡng và cảnh Q01 giả.
- [x] Hiện tên đối tượng lân cận với nút và phím N (FB-11); giới hạn khoảng
      cách và tránh che nhau hoặc dấu mục tiêu. Đã kiểm thử bộ lọc và cảnh giả
      lập trên desktop/mobile; chưa thay thế chơi thử với máy chủ thực.
- [x] Cải thiện độ ổn định tên khi xoay camera: cập nhật phép chiếu mỗi khung
      hình và ưu tiên nhẹ nhãn đang hiện, với vùng đệm khoảng cách để giảm
      nhấp nháy. Đã kiểm thử bộ lọc và xoay camera trong trình duyệt với dữ
      liệu giả; chưa đo hiệu năng trên thiết bị cấu hình thấp nhất.
- [x] Đưa năm mô hình KernelCAD sẵn có vào đúng ngữ cảnh: ba lô Q01, túi dây
      Q03, hộp sơ cứu Q08, cảm biến Q19 và bộ ghi trên giá đọc Q20. Vật phẩm
      nhiệm vụ hiển thị theo trạng thái có sẵn; không thêm va chạm hay thay đổi
      luật thu thập. Đã kiểm tra trạng thái cảnh Babylon với dữ liệu giả; vẫn
      cần chơi thử các tuyến với máy chủ thực.
- [x] Điều chỉnh tỉ lệ năm mô hình này so với nhân vật; đặt bộ ghi trên mặt
      bàn và kiểm tra vị trí với cả năm vùng trại bằng cảnh 3D dữ liệu giả.
- [x] Thêm cây chuối, dương xỉ và lá súng làm cảnh quan; thêm ếch idle ven
      hồ và dơi bay trong hang. Không thêm va chạm, thu hoạch hay phần thưởng;
      cây chuối ẩn khi che người chơi. Đã kiểm tra vị trí, hoạt ảnh và cảnh 3D
      bằng dữ liệu giả; vẫn cần chơi thử và đo hiệu năng trên thiết bị thực.
- [x] Cho gấu hang đi vòng qua các bộ va chạm của tường hang khi truy đuổi
      hoặc quay về; giữ việc truy đuổi trong lãnh thổ và ngăn tấn công xuyên
      tường. Kiểm thử đơn vị bao phủ góc hang, đường về, đòn đánh bị chặn và
      giới hạn lãnh thổ.
- [x] Tạo ánh sáng riêng cho nền hang và cho phép đèn thám hiểm chiếu sáng
      nền khi được trang bị. Đã kiểm tra hai trạng thái bằng dữ liệu giả;
      vẫn cần chơi thử với máy chủ thực.
- [x] Thêm một con hươu hiền trong rừng: đi quanh khu vực và chạy tránh khi
      người chơi đến gần, dùng hoạt ảnh đi/chạy và va chạm địa hình hiện có.
      Đây là sinh vật trang trí phía máy khách, chưa có săn bắt hay phần thưởng;
      đã kiểm tra bằng dữ liệu giả, vẫn cần chơi thử với máy chủ thực.
- [x] Cho hươu xen kẽ đi quanh và dừng kiếm ăn bằng hoạt ảnh riêng; khi người
      chơi đến gần, hươu ngừng ăn và chạy tránh ngay. Đã kiểm thử chuyển trạng
      thái và quan sát cảnh 3D tách biệt; chưa chơi thử với máy chủ thực.
- [x] Bổ sung các cụm tre trang trí hai bên suối, tránh các địa điểm nhiệm vụ,
      trại và điểm tài nguyên; không có va chạm hay thu thập. Đã kiểm thử vị trí
      và kiểm tra cảnh 3D bằng dữ liệu giả; chưa chơi thử với máy chủ thực.
- [x] Cảnh báo trước đòn đánh của gấu hang bằng vòng đỏ nhấp nháy theo tầm
      đánh và thông báo chữ Việt/Anh cho trình đọc màn hình. Đã kiểm tra trạng
      thái và giao diện bằng dữ liệu giả; vẫn cần chơi thử độ trễ với máy chủ thực.
- [x] Báo sớm khi gấu phát hiện hoặc truy đuổi người chơi, phân biệt với cảnh
      báo đòn đánh; biển EX06 mô tả bán kính phát hiện và ý nghĩa vòng cảnh
      báo. Đã kiểm tra ranh giới máy chủ, Socket.IO với cơ sở dữ liệu tách
      biệt và giao diện máy khách bằng trạng thái giả; vẫn cần chơi thử thực tế.
- [x] Bổ sung phản hồi của Linh và An khi chia sẻ nhật ký EX10, cho phép đọc
      lại trong túi đồ và thêm lời An ở Q29 nếu nhật ký đã được chia sẻ. Phân
      biệt chia sẻ sau khi cuộc họp kết thúc; không thay đổi lựa chọn tháp.
      Đã kiểm tra giao diện bằng dữ liệu giả và việc lưu nhật ký bằng máy chủ thực.
- [x] Sau EX07, cho phép trao đổi với Linh về lịch sử các mốc nước và đọc lại
      lời thoại trong bản sao; nhận riêng 2 quặng sắt tùy chọn tại kho. Bản lưu
      cũ có thể nhận một lần, không chặn EX10 hay thay đổi Q29; Linh không rời
      diễn tập để đối thoại. Đã kiểm thử dữ liệu tách biệt và giao diện giả lập.
- [x] Sau khi trao đổi với Linh, có thể hỏi An về các ghi chép EX07 và đọc
      lại lời thoại; không thêm phần thưởng hoặc ảnh hưởng Q29. An phải đã gia
      nhập và không bận diễn tập hay làm vườn. Đã kiểm tra lưu qua đăng nhập
      bằng PostgreSQL tách biệt và giao diện trình duyệt với dữ liệu giả.
- [x] Hiển thị lý do tạm dừng công việc Duy/An theo nhân vật: diễn tập, hộ
      tống lõi, giải cứu hoặc điểm tài nguyên đang hồi. Lý do được lưu trên máy
      chủ, xóa khi công việc tiếp tục; bản lưu cũ vẫn được chấp nhận. Đã kiểm
      thử máy khách và tích hợp PostgreSQL với cơ sở dữ liệu tách biệt.
- [x] Báo số ô ba lô bị vượt và tạm khóa thao tác nhận hoặc thu hồi công cụ
      Duy/An khi không đủ chỗ, tính cả các chồng đồ và phần thưởng. Công thức
      hoàn trả dùng chung hai phía; máy chủ vẫn kiểm tra lại và giữ vật phẩm
      khi từ chối. Đã kiểm thử PostgreSQL tách biệt và giao diện bằng dữ liệu giả.
- [x] Hiển thị số lượng vật tư còn cần khi giao Duy/An chăm luống trại hoặc
      luống bản địa, cùng lý do Duy bận và yêu cầu giữ hạt cho Q10. Tính công
      cụ trên tay và bỏ qua hạt/nước của các bước đã làm; máy chủ vẫn xác thực.
      Đã kiểm thử logic máy khách và các vòng chăm vườn phía máy chủ.
- [x] Báo và khóa giao Duy thu thập khi thiếu kho, công cụ hoặc không có điểm
      tài nguyên sẵn sàng gần trại. Máy khách và máy chủ dùng chung quy tắc
      chọn điểm gần nhất; điểm hồi đúng hạn được dùng lại. Đã kiểm thử cả năm
      vị trí trại, EX04 và tích hợp PostgreSQL tách biệt.
- [x] Cho phép chọn bán kính 15, 30 hoặc 60 đơn vị quanh trại khi giao Duy
      thu thập; máy chủ chọn điểm sẵn sàng gần nhất trong phạm vi và giữ tương
      thích lệnh cũ ở mức 60. Đã kiểm thử máy khách, API và lưu qua đăng nhập
      với PostgreSQL tách biệt. Giới hạn này chưa bảo đảm tuyến đi an toàn hay
      tránh động vật; các việc đó vẫn còn mở.
- [x] Hiển thị tài nguyên, công cụ, điểm được giao và tiến độ thu thập của Duy;
      đánh dấu đích trên bản đồ và phân biệt với vị trí hiện tại của anh ấy.
      Báo rõ nếu không nhận diện được điểm, giữ thông tin lý do chờ và thu hồi.
      Đã kiểm thử máy khách với dữ liệu giả; chưa chơi thử trên dữ liệu thật.
- [x] Cho phép tạm dừng và tiếp tục việc thu thập của Duy tại bảng kế hoạch
      mà không thu hồi công cụ hay xóa tiến độ. Trạng thái lưu qua đăng nhập;
      diễn tập và các lý do chờ tự động vẫn được ưu tiên. Thời gian tạm dừng
      không được tính vào lượt làm việc. Đã kiểm thử máy khách và PostgreSQL
      tách biệt; chưa chơi thử trên dữ liệu thật.
- [x] Cho phép tạm dừng và tiếp tục Duy/An chăm luống trại hoặc luống bản địa,
      giữ công cụ, vật tư và tiến độ; cây đã tưới vẫn lớn trong thời gian chơi
      hoạt động. Chỉ thu hoạch sau khi tiếp tục, và vẫn ưu tiên diễn tập/giải cứu.
      Đã kiểm thử bản lưu cũ, hoàn trả và đăng nhập lại với PostgreSQL tách biệt;
      chưa chơi thử trên dữ liệu thật.
- [x] Hoàn thiện động vật hoang dã tự vệ: kích hoạt và xác thực lợn rừng,
      tính đến các chướng ngại vật khác trong thế giới, bổ sung cảnh báo cho
      lợn rừng và động tác né tiêu hao thể lực của người chơi, rồi chơi thử chiến
      đấu và hồi phục với máy khách và máy chủ thực.
  - [x] Kích hoạt lợn rừng trong population, heartbeat và nhánh tấn công cùng
    gấu hang; máy chủ phục hồi máu/thời gian hồi sinh, kiểm tra weapon, tầm,
    stamina và obstacle path; máy khách đọc/snapshot và hiển thị nhãn lợn rừng.
    Đã kiểm thử logic defensive wildlife và 142 unit game; chưa thay asset thật
    và chưa chơi thử live toàn tuyến.
  - [x] Thêm né trái/phải tiêu tốn 18 stamina, ngắt chase/windup và đặt
    cooldown 2 giây; unit server/client đã kiểm thử.
  - [x] Cảnh báo máy khách bao phủ cả lợn rừng và gấu; hiển thị trạng thái phát
    hiện, truy đuổi và chuẩn bị tấn công theo từng loài.
- [x] Hoàn thiện phần tham gia cốt truyện EX07/EX10: Linh và An theo người chơi,
      tìm đường đến hai mốc hồ, cùng trao đổi và để lại lời thoại trong nhật ký.
      Có thể giải tán và mời lại; diễn tập, cứu hộ và làm vườn được ưu tiên,
      không hủy công việc. Bản lưu EX10 cũ có thể mời lại mà giữ các mốc đã ghi.
      Máy chủ xác thực nhóm, công việc và vị trí người chơi; khoảng cách NPC
      được máy khách kiểm tra, chưa phải mô phỏng vị trí NPC trên máy chủ.
      Đã chơi tự động trên trình duyệt và máy chủ/PostgreSQL tách biệt trước
      Q29 và sau từng chính sách RESCUE/PRESERVE/BALANCED bằng bản lưu chuẩn bị
      sẵn, bao gồm tải lại giữa hai mốc; không thay đổi lựa chọn tháp.
- [x] Mở rộng công việc hỗ trợ vượt ra ngoài các vòng lặp Duy/An hiện tại để
      bao gồm các vai trò được phê duyệt, vùng an toàn do người chơi chọn,
      gợi ý và điều khiển công việc; xử lý rõ ràng nguy hiểm, thời tiết, thiếu
      đầu vào và kho đầy. Xác thực xuyên suốt việc làm hiển thị và hành vi theo
      thời gian hoạt động.
  - [x] Mở vai trò thu thập sợi thực vật cho Duy, dùng rìu đá, chọn node sợi
    gần trại theo bán kính và hoàn trả công cụ/vật tư khi kết thúc. Máy khách
    và máy chủ dùng chung union job/tool và kiểm tra snapshot. Phần thời tiết,
    vùng an toàn tùy chỉnh và cảnh báo kho đầy vẫn mở.
  - [x] Thêm lý do chặn `weather`, `danger`, `inventory_full`, `missing_input`
    và `safe_region` vào snapshot công việc NPC cùng nội dung Việt/Anh; máy chủ
    chuyển sang chờ thời tiết/nguy hiểm động vật và kiểm tra bố trí hiển thị.
- [x] Hoàn thiện sự đa dạng động vật hoang dã, môi trường và mỹ thuật hang
      như đề xuất; xác minh nét riêng và tuyến đường của các vùng mà không cản
      trở cốt truyện chính.
  - [x] Thêm lợn rừng vào population cảnh, snapshot máy khách và điểm tương tác;
    giữ gấu, deer/animal ambient và hazard ring riêng trong pipeline cảnh.
    Đã kiểm thử parser/scene/wildlife unit. Thay asset/licensing ngoài game
    và kiểm tra mỹ thuật hang đầy đủ vẫn chưa hoàn thành.
  - [x] Cảnh báo lợn rừng được bổ sung song song cảnh báo gấu và cập nhật asset
    audit; phần thay asset/live và mỹ thuật hang vẫn nằm trong kiểm thử tay.
- [x] Chơi thử EX01–EX10 và cả hai lựa chọn liên quan động vật hoang dã với
      phía máy chủ thực, bao gồm kết nối lại, bản lưu cũ, phần thưởng và các trường
      hợp biên của túi đồ. Chơi lại Q01–Q30 và kiểm tra mọi vùng đổ bộ sau khi
      mở rộng, đồng thời đo nhịp độ so với mục tiêu MVP.
  - [x] Thêm script smoke tích hợp cho chợ, realtime, hồi máu/vật tư và ký quỹ;
    chưa thay thế lượt chơi live EX01–EX10 đầy đủ.
  - [x] Thêm script `test:exploration` gom unit EX/wildlife/incapacitation để
    kiểm tra EX01–EX10 và các lựa chọn động vật bằng máy chủ thực.
- **Đã triển khai xuyên suốt lát cắt Q01–Q05 (cấp 1–5).** Các mục tiêu nhiệm
  vụ được thực hiện trong thế giới Babylon.js: mỗi mục tiêu khả dụng hiển thị
  điểm đánh dấu tia sáng/vòng tròn, HUD nhắc `E` khi người chơi trong tầm,
  và bảng nhiệm vụ liệt kê mọi hành động kèm vị trí và khoảng cách. Công trình
  trại, điểm tài nguyên, kho đồ khởi đầu, Linh, cột tín hiệu, điểm cao đặt
  radio và bầu trời bão phản ánh ảnh chụp trạng thái của máy chủ.
- Máy chủ quyết định cả vị trí lẫn tiến trình: mỗi lệnh liên quan không gian
  mang theo vị trí người chơi, vị trí này phải có thể đến được từ vị trí chấp
  nhận gần nhất ở tốc độ chạy và nằm trong bán kính tương tác của bố cục thế
  giới dùng chung (`apps/server/src/game/world-layout.ts`, được sao chép chính
  xác từng byte ở máy khách và có kiểm thử bảo đảm). Chuyển động được truyền qua
  Socket.IO và điều chỉnh khi bị từ chối.
- Socket.IO (`/api/socket.io`) xác thực cookie phiên HttpOnly trong lúc bắt tay
  và ngắt socket khi đăng xuất. Đã triển khai trò chuyện thế giới, bạn bè và
  trạng thái hiện diện, tin nhắn riêng chỉ giữa bạn bè, tắt tiếng/chặn/báo cáo,
  giới hạn tốc độ trò chuyện theo tài khoản, kiểm duyệt nội dung trùng lặp/độ dài/ký
  tự điều khiển, từ ngữ tùy chọn được che, tự ẩn sau ba báo cáo và nhật ký
  `audit_events`.
- Kiểm thử tích hợp PostgreSQL (`npm run test:integration`) chạy trên cơ sở
  dữ liệu `*_test` chuyên dụng và bao phủ toàn bộ hành trình Q01–Q05, thực hiện
  lại không gây tác dụng trùng, từ chối vị trí/dịch chuyển tức thời, khôi phục
  sau đăng xuất/đăng nhập, xác thực socket, trò chuyện, bạn bè, tin nhắn riêng, chặn,
  báo cáo và tự ẩn.
- Một lượt chơi trên trình duyệt ở bản dev đã hoàn thành Q01–Q05 chỉ bằng di
  chuyển WASD/Shift và `E` (bao gồm 2 phút chuẩn bị bão khi hoạt động), còn
  người chơi thứ hai được điều khiển bằng tập lệnh đã xác minh trò chuyện thế giới trực
  tiếp, chấp nhận kết bạn và tin nhắn riêng.
- **Mô hình trại và điều hướng:** nơi trú Q01 là mái nghiêng bằng lá (CC0) có
  đệm ngủ, còn trạm chỉ huy Q05 là nhà gỗ kín có cột radio (CC0), cả hai đều
  có bộ va chạm theo mặt bằng. Chuyển động trượt quanh thân cây/đá với bộ va
  chạm thân cây nhỏ hơn; đường dẫn và mũi tên chỉ theo tuyến A* tới mục tiêu
  tiếp theo hoặc vật liệu còn thiếu, F tự động di chuyển, và cây che camera
  được ẩn đi.
- **Cấu trúc máy khách, i18n và mã lỗi:** mã nguồn máy khách được nhóm theo tính năng
  (`apps/client/src/features/{auth,character,quests,gathering,inventory,world,social,perf}`,
  cùng `shared/` và `i18n/`; xem README của máy khách). Văn bản Giao diện nằm trong
  `vi.json`/`en.json`. Lỗi máy chủ trả về `code` + `params` ổn định
  (`apps/server/src/common/error-codes.ts`, được sao chép ở máy khách) để máy khách
  dịch; kiểm thử bảo đảm sự đồng bộ và độ bao phủ bản dịch.
- **Điều chỉnh Q01–Q05 về nhịp độ:** đảo hiện rộng ~180 × 130 m với đồi, rừng
  rậm phía bắc, mỏ đá trên đồi và mạch sắt sâu trong rừng, cánh đồng sợi và
  các bãi biển. 318 điểm tài nguyên được tạo từ một giá trị sinh dữ liệu chung. Việc thu thập
  do máy chủ quyết định (`gather_resource`): cây cần cầm rìu đá, đá và sắt cần
  cuốc chim đá, mỗi lần thu thập có thời lượng (1–2.5 s), và điểm tài nguyên
  cạn rồi tái sinh theo thời gian chơi chủ động được tín hiệu duy trì theo dõi. Người
  chơi chế tạo công cụ, dây thừng và ván (`craft_item`), trang bị vật phẩm
  (`equip_item` / `unequip_item`), dọn cây đổ để đến Linh, khai thác sắt cho
  máy thu và công trình cấp 5, và cưa ván cho Trạm chỉ huy. Tuyến mô phỏng tối
  ưu cần ~65 lần thu thập / 10 phút; một chương trình tự động trình duyệt biết hoàn hảo vị trí
  các điểm cần ~12 phút với thao tác WASD/E/Q thực.
- **HUD:** bảng theo dõi nhiệm vụ gọn (mục tiêu hiện tại cùng "vật liệu còn
  thiếu", nguồn gần nhất và hướng la bàn) và mở rộng bằng `J`. Danh sách hành
  động có thể thu gọn, gợi ý phím ẩn bằng `H`, và thông báo tự biến mất.
  `Tab`/`I` mở ba lô với các ô trang bị, 24 ô túi và chế tạo.
- Kết quả đo sau điều chỉnh (bản dựng phát hành, `?perf=1`/`F3`, Apple M1 Pro,
  Chrome 150/Electron, DPR 2): tải nguội đến cảnh có thể chơi 0.52 s (tải ấm
  0.32 s), thiết lập cảnh 0.13–0.17 s, 120 FPS (giới hạn bởi màn hình), thời
  gian khung hình p95 9.1–9.3 ms, 19–30 lệnh vẽ (mẫu dựng sẵn dạng bản thể),
  120k–134k tam giác hoạt động, 300–404 lưới hoạt động, JS heap 183–193 MB,
  truyền 2.6 MB khi tải nguội. Các bundle: 104 KB gzip cho điểm vào Giao diện, 1.72 MB
  gzip cho khối mã cảnh Babylon.
- **Nguyên mẫu Q06–Q10:** các vị trí được máy chủ xác thực và hành động có
  hướng dẫn bao phủ chỗ qua suối, vườn, giải cứu và hộ tống Duy, đường mòn và
  công trình cộng đồng cấp 10. Thế giới hiển thị chỗ qua suối, cây trồng phát
  triển, Duy, nhà, vườn và vật tư nhiệm vụ. Có thể chơi trồng trọt, lọc nước,
  giao việc cho Duy và sản xuất theo thời gian hoạt động, cùng bản đồ vùng được
  lưu. Cấp 10 có cơ chế ký quỹ công trình và vật tư xác định; việc thu thập
  tuân theo sức chứa túi. Một hành trình PostgreSQL hoàn thành Q01–Q10, thử
  lại việc nộp nhiệm vụ và xác minh lưu trạng thái sau đăng xuất/đăng nhập.
  Kiểm tra trên trình duyệt bao phủ Q06 và cảnh/bản đồ cấp 10, bao gồm lưu
  trạng thái điểm đánh dấu.
- **Nguyên mẫu Q11–Q30:** có thể chơi tuyến nhiệm vụ theo thứ tự, ký quỹ công
  trình và các mô hình bến cảng đến cấp 30. Hành trình hướng dẫn được máy chủ
  xác thực yêu cầu hai dân làng đã gia nhập khác nhau và hai suất ăn; hành
  trình giữ nguyên hàng hóa và tiếp tục từ tiến trình đã lưu. Có thể lái
  thuyền 3D theo tám hướng hoặc chọn chế độ lái có quán tính, tăng tốc, bẻ lái,
  phanh và ảnh hưởng gió đơn giản; máy chủ kiểm tra nguy hiểm trên toàn bộ
  đoạn đường. Đây là mô hình arcade, không mô phỏng thủy động lực học hoặc sóng.
  Hai giá đỡ mỏ của Q23 có vị trí được xác thực riêng và mô hình tạm
  được lưu; hai vách mỏ chặn người và xe sau khi mở lối, nhưng chưa mô phỏng
  sập hầm. Xe kéo lõi Q23 có vị trí và dây kéo được máy
  chủ lưu, kiểm tra vật cản địa hình và tài nguyên; có thể đổi sang mang nếu bị
  kẹt. Kiểm thử riêng đã đi từ mỏ đến tiền tiêu, tải lại và giao lõi. Xe chưa
  xét va chạm với mọi công trình và chưa có vật lý đầy đủ. Vật phẩm nhiệm vụ được bảo vệ được liệt kê
  riêng trong ba lô và không thể giao dịch.
- Chợ bến cảng hiển thị trạng thái hiện diện Socket.IO trực tiếp của người chơi
  đủ điều kiện khi bảng chợ của họ đang mở. Trạng thái hiện diện tuân theo
  chặn và tắt tiếng, loại bỏ trùng lặp giữa nhiều phiên và kết nối lại sau khi
  mất kết nối. Một cầu tàu 3D dùng chung đơn giản hiển thị nhân vật đại diện tạm có thể
  di chuyển; máy chủ xác thực vị trí. Vị trí chỉ tồn tại tạm thời và được chia
  sẻ giữa các tab trên một phiên bản máy chủ.
- Còn tồn đọng: một lượt chơi Q07–Q30 đầy đủ do người thực hiện trên trình
  duyệt, xác minh toàn bộ hành trình từ mọi vùng đổ bộ, đo nhịp độ và đo trên
  thiết bị mục tiêu cấu hình thấp nhất. Các vật phẩm nhiệm vụ được lưu riêng;
  chưa triển khai hủy/hoàn trả công trình. Các hệ thống lối chơi đầy đủ, thế giới bến cảng sẵn sàng cho
  bản phát hành và tài nguyên 3D hoàn thiện vẫn chưa xong.

## 2. Các quyết định cần giữ nguyên

- **Máy khách:** TypeScript, Vite, React, Babylon.js. React phụ trách menu và HUD;
  Babylon phụ trách kết xuất, camera, hoạt ảnh và đầu vào.
- **Phía máy chủ:** TypeScript, kiến trúc nguyên khối theo mô-đun NestJS, REST API, cổng kết nối Socket.IO.
- **Dữ liệu:** PostgreSQL qua TypeORM; mọi thay đổi lược đồ đều dùng bản di chuyển lược đồ.
  Không bật TypeORM `synchronize` ngoài các kiểm thử tạm thời.
- **Xác thực:** tài khoản do trò chơi quản lý và phiên phía máy chủ sử dụng
  Argon2id cùng cookie HttpOnly. Không tự triển khai các nguyên thủy mật mã.
- **Quyền quyết định:** máy khách gửi ý định; phía máy chủ xác thực và ghi nhận kết quả
  lối chơi. Lưu túi đồ, tiến trình nhiệm vụ, cấp đảo và kết quả giao dịch trên
  máy chủ.
- **Thời gian thực:** Socket.IO cho trò chuyện, trạng thái hiện diện và bến cảng cấp
  30. Hoãn Redis và Colyseus cho đến khi số đo chứng minh cần dùng.
- **Vận hành:** PostgreSQL cục bộ để phát triển; GitHub Actions để kiểm tra và
  dựng ảnh; Kubernetes/Argo CD hiện có để triển khai theo giai đoạn.
- **Cấu hình:** bí mật và giá trị riêng theo máy lấy từ biến môi trường. Chỉ
  ghi nhận `.env.example`, không bao giờ ghi nhận `.env` đã điền giá trị.

## 3. Trình tự bàn giao

Các phụ thuộc đi từ thiết lập kho mã → nền tảng máy khách có thể chơi →
nền tảng phía máy chủ → lát cắt dọc Q01–Q05 → các lát cắt nhiệm vụ sau → chợ Q30.
Giữ công cụ đo hiệu năng trình kết xuất và trình xem tài nguyên làm công cụ; không
biến chúng thành ứng dụng trò chơi.

### Giai đoạn 0 — Nền tảng kho mã và phát triển cục bộ

**Công việc**

- [x] Giữ các thay đổi của dự án trong kho mã trò chơi lồng nhau này; bảo toàn
      tài liệu và công việc về tài nguyên hiện có.
- [x] Thêm `.gitignore` riêng cho dự án để bỏ qua phụ thuộc, đầu ra bản dựng,
      tệp môi trường cục bộ và sản phẩm kiểm thử.
- [x] Tạo ứng dụng máy khách và máy chủ riêng với các lệnh cài đặt, phát triển, dựng,
      kiểm tra kiểu và kiểm thử có thể chạy lặp lại.
- [x] Thêm mẫu cấu hình cục bộ và ghi rõ các giá trị cần cung cấp trước khi
      mỗi dịch vụ khởi động.
- [x] Tạo/sử dụng cơ sở dữ liệu PostgreSQL cục bộ mà không thay đổi cấu hình
      Homebrew toàn cục hoặc lưu thông tin xác thực trong mã nguồn.
- [x] Thêm điểm cuối kiểm tra khả năng sẵn sàng của phía máy chủ, phân biệt tình
      trạng API với kết nối cơ sở dữ liệu.

**Điều kiện nghiệm thu**

- Cài đặt sạch có thể dựng cả hai ứng dụng.
- Máy khách khởi động mà không cần thông tin xác thực phía máy chủ.
- Khi thiếu cấu hình cơ sở dữ liệu, API báo `not_configured` và kiểm tra sẵn
  sàng trả HTTP 503; khi có cấu hình, kết quả phản ánh truy vấn PostgreSQL thực.
- Đồng bộ lược đồ tự động luôn bị tắt. Trình chạy di chuyển lược đồ và bản di
  chuyển lược đồ đầu tiên được bổ sung cùng các thực thể tài khoản/phiên ở Giai
  đoạn 2; quá trình khởi động không bao giờ âm thầm tạo hoặc thay đổi lược đồ
  trên môi trường vận hành thực tế.

### Giai đoạn 1 — Lát cắt 0: cảnh đầu tiên có thể chơi

**Công việc máy khách**

- [x] Tạo khung trò chơi: canvas, HUD, trạng thái tải/lỗi và ranh giới rõ ràng giữa
      React và Babylon. Hoãn phần đổ bộ/thiết lập đến Giai đoạn 3.
- [x] Dựng một đảo ít đa giác nhỏ tạm thời với bố cục xác định; tái sử dụng tài
      nguyên có giấy phép khi bổ sung nội dung cảnh.
- [x] Thêm nhân vật góc nhìn thứ ba tạm thời, camera xoay quanh/theo dõi, di
      chuyển WASD, chạy nhanh và va chạm/giới hạn.
- [x] Thêm các điểm tài nguyên có thể tương tác; thu thập bằng thao tác chủ
      động và báo kết quả trên HUD.
- [x] Xử lý thay đổi kích thước, lỗi khởi tạo WebGL2 và dọn dẹp cảnh. Thêm xử
      lý lỗi tải tài nguyên khi đưa tài nguyên bên ngoài vào.
- [x] Đo tải nguội, FPS, thời gian khung hình p95, lệnh vẽ, tam giác và bộ
      nhớ. Giữ các mục tiêu đo hiệu năng MVP làm giới hạn cần đo, không phải
      khẳng định chưa được xác minh.
      (Lớp hiển thị `F3`/`?perf=1` và `window.__islandPerf()`; số liệu cơ sở ở trên.)

**Điều kiện nghiệm thu**

- Không rơi xuyên địa hình, rời đảo thử nghiệm hoặc bị kẹt di chuyển sau khi
  mất tiêu điểm.
- Người chơi có thể đến gần, thu thập và thấy số lượng trên HUD cục bộ cập nhật.
- Cảnh đạt ngưỡng FPS trên thiết bị mục tiêu đã chọn, hoặc phần chênh lệch còn
  lại và biện pháp giảm thiểu được ghi nhận trước khi thêm nội dung.
  _Chênh lệch đã ghi nhận:_ mới chỉ đo trên máy phát triển M1 Pro (nằm tốt
  trong giới hạn 150 lệnh vẽ / 200k tam giác / 20 MB). Biện pháp: chạy cùng
  lớp hiển thị trên thiết bị được hỗ trợ có cấu hình thấp nhất trước khi thêm
  vùng mới; chia khối mã cảnh 1.72 MB gzip nếu thời gian tải trên thiết bị đó
  vượt giới hạn.

### Giai đoạn 2 — Nền tảng trực tuyến và lưu trạng thái

**Công việc phía máy chủ**

- [x] Thêm cấu hình môi trường và `/health` cùng kiểm tra sẵn sàng cơ sở dữ
      liệu; lỗi có cấu trúc, ID yêu cầu và ghi nhật ký ứng dụng an toàn vẫn chưa xong.
- [x] Kết nối TypeORM với PostgreSQL, tắt đồng bộ schema.
- [x] Thêm chuyển đổi dữ liệu ban đầu cho tài khoản, phiên và trạng thái trò chơi.
- [x] Triển khai đăng ký, đăng nhập, đăng xuất và tra cứu phiên hiện tại bằng
      Argon2id, giới hạn tốc độ, hết hạn/thu hồi phiên và chính sách cookie HttpOnly.
- [x] Thêm lưu trạng thái Đảo/Character thuộc tài khoản và quản lý phiên bản
      trạng thái.
- [x] Thêm ranh giới xử lý lệnh cho yêu cầu thay đổi trạng thái: kiểm tra
      quyền sở hữu, cấp, nhiệm vụ đang hoạt động, túi đồ và `requestId` ở
      phía máy chủ.
- [x] Thêm xác thực vị trí/khoảng cách trong thế giới do máy chủ quyết định
      khi tương tác nhiệm vụ theo không gian thay thế bảng thử nghiệm hiện tại.
- [x] Thêm xác thực phiên Socket.IO; không tin ID người dùng do máy khách cung cấp.
- [x] Áp dụng chuyển đổi dữ liệu ban đầu và xác minh thủ công xác thực, lưu trạng thái
      nhiệm vụ, kết nối lại và hoàn thành cấp 5 với cơ sở dữ liệu PostgreSQL
      đã cấu hình.
- [x] Thêm kiểm thử tích hợp tự động có thể chạy lặp lại với cơ sở dữ liệu
      kiểm thử chuyên dụng; không bao giờ truncate cơ sở dữ liệu cục bộ của
      người dùng.

**Điều kiện nghiệm thu**

- Đăng ký/đăng nhập/đăng xuất/kết nối lại hoạt động với PostgreSQL.
- Cấu hình, thông tin xác thực hoặc trạng thái sẵn sàng cơ sở dữ liệu không
  hợp lệ tạo ra lỗi rõ ràng; không giả phản hồi thành công hoặc dự phòng bằng
  lưu trạng thái trong bộ nhớ.
- Thử lại cùng một `requestId` làm thay đổi trạng thái không nhân đôi tác dụng.

### Giai đoạn 3 — Lát cắt 1: Q01–Q05 (cấp 1–5)

**Công việc lối chơi**

- [x] Thêm thiết lập nhân vật một lần, giới tính và năm lựa chọn đổ bộ; vùng
      được chọn quyết định vị trí xuất hiện ban đầu trong cảnh.
- [x] Triển khai trạng thái do máy chủ quản lý, túi đồ, các điểm tài nguyên
      hữu hạn, công thức/tiêu thụ cơ bản, lửa trại, nơi trú và kho an toàn cho
      Q01–Q05.
- [x] Triển khai chuyển trạng thái Q01–Q05 do máy chủ quản lý và ID mục tiêu
      ổn định; chỉ các lệnh máy chủ đã xác thực mới được phép tiến triển mục
      tiêu hoặc cấp phần thưởng.
- [x] Thêm giải cứu Linh, sửa radio, cảnh báo bão theo thời gian hoạt động,
      sự kiện bão và các phương án khôi phục bằng sửa chữa.
- [x] Thêm ảnh chụp trạng thái PostgreSQL và lưu trạng thái khi kết nối lại.
      Hao hụt chỉ số sinh tồn, cây trồng và sản xuất của dân làng chưa thuộc
      lát cắt này.
- [x] Thêm trò chuyện thế giới, bạn bè, tin nhắn riêng, tắt tiếng/chặn/báo cáo, giới
      hạn tốc độ và các điểm tích hợp kiểm duyệt/kiểm toán tối thiểu theo phạm
      vi MVP.
- [x] Thay bảng thử nghiệm bằng tương tác trong thế giới (điểm đánh dấu, lời
      nhắc `E`, hành động nhiệm vụ bị giới hạn theo khoảng cách) cho Q01–Q05.
- [x] Thêm hướng dẫn nhập môn, tiến độ mục tiêu, túi đồ, lỗi máy chủ và hành
      động khôi phục vào HUD/bảng thử nghiệm.

**Điều kiện nghiệm thu**

- Người chơi mới có thể hoàn thành Q01–Q05 đến cấp 5. Đã xác minh bằng hành
  trình kiểm thử tích hợp PostgreSQL và một lượt chơi trên trình duyệt chỉ dùng
  di chuyển và `E`. Mục tiêu nhịp độ 45–60 phút vẫn cần người chơi thử; điều
  chỉnh di chuyển, hội thoại và tương tác thế giới theo kết quả.
- Tiến trình, tài nguyên và phần thưởng nhiệm vụ vẫn nguyên vẹn sau khi kết
  nối lại và gửi yêu cầu trùng, không mất hoặc nhân đôi.
- Bão có cảnh báo trước, có thể thử lại và không thể phá hủy vật phẩm then chốt
  của nhiệm vụ hoặc chặn tiến trình.
- Bảo vệ cấp 1–29 được thực thi bằng quy tắc phía máy chủ, không chỉ ẩn Giao diện. Không
  API hay sự kiện socket nào tiết lộ vị trí/nhân vật đại diện người chơi khác, giao dịch,
  chuyển vật phẩm hoặc chiến đấu; trò chuyện chỉ truyền văn bản.

### Giai đoạn 4 — Lát cắt 2: Q06–Q10 (cấp 6–10)

- [x] Triển khai chỗ qua suối, điểm đánh dấu bản đồ, nguồn hạt giống bảo đảm,
      trồng trọt, lọc nước, nhà ở và giải cứu Duy.
- [x] Thêm các công việc hữu ích đầu tiên của Duy; tạm dừng sản xuất khi đảo
      không hoạt động và tránh yêu cầu bảo trì bắt buộc.
- [x] Thêm vật tư ràng buộc nhiệm vụ và nguồn thay thế cho vật liệu thiết yếu.
      Thêm kiểm kê vật tư từ túi, trạm tiếp tế và kho thuyền khi thuyền ở bờ;
      không dùng kho thuyền đang ra khơi. Thêm hủy ký quỹ cho các dự án Q05,
      Q10, Q15, Q20, Q25 và Q30, hoàn trả vào túi và giữ nguyên khi túi đầy;
      request phát lại không hoàn trả hai lần. Đã kiểm thử máy khách và tích hợp
      PostgreSQL tách biệt. Các dòng vật tư ràng buộc mới vẫn tiếp tục được bảo
      vệ cùng logic bản lưu cũ.
- [x] Kiểm thử hành động kiểm duyệt trò chuyện và lưu trạng thái quan hệ xã hội.
      (`test/integration/realtime.integration-spec.ts`)

**Điều kiện nghiệm thu:** mọi tuyến Q06–Q10 đều hoàn thành được mà không cần
giao dịch, vật phẩm rơi ngẫu nhiên, bộ đếm thời gian ngoại tuyến dài hoặc một
vùng đổ bộ cụ thể. Hành trình PostgreSQL bao phủ điểm đổ bộ phía tây và cả hai
lựa chọn Duy/động vật đều có kiểm thử đơn vị; khả năng đến các địa danh được
kiểm thử cho cả năm vùng. Hành trình đầy đủ cho các vùng còn lại và chơi thử
bởi người thật vẫn chưa xong.

### Giai đoạn 5 — Lát cắt 3: Q11–Q20 (cấp 11–20)

- [x] Thêm Q11: đường mòn vách đá phía tây, khai thác yêu cầu cuốc chim, mẫu
      vật và dây an toàn được bảo đảm, cùng bước nộp nhiệm vụ cấp 11. Các bản
      lưu cấp 10 hiện có mở khóa Q11; hành trình tích hợp đạt cấp 11.
- [x] Thêm chuỗi nhiệm vụ nguyên mẫu Q12–Q15, các vị trí được máy chủ xác
      thực, lựa chọn giải cứu/thời tiết được lưu, vật tư nhiệm vụ được bảo đảm
      và ký quỹ công trình cấp 15. Hành trình tích hợp đạt cấp 15; cả hai thứ
      tự ưu tiên giải cứu và các lựa chọn máy phát điện đều có kiểm thử đơn vị.
- [x] Giữ ba trang nhật ký Q13 dưới dạng tài liệu được bảo vệ, có thể đọc,
      yêu cầu đủ cả ba trước khi phơi khô và chuyển đổi các trang đã thu thập
      trước đó.
- [x] Yêu cầu thứ tự giải cứu đã chọn của Q14 bao gồm hộ tống đến bờ an toàn,
      với An theo sau được hiển thị và pin được bảo vệ cho đến khi giao; khôi
      phục pin chưa giao và tiếp tục công nhận các mốc giải cứu trong bản lưu cũ.
- [x] Cho phép người chơi lên và lái bè Q14 trong đầm phá, xuống tại điểm đổ
      bộ rồi lên lại; lưu trạng thái lên bè và các mốc giải cứu.
- [x] Thêm chuỗi nhiệm vụ nguyên mẫu Q16–Q20, mục tiêu được máy chủ xác thực,
      tiến trình được lưu, vật tư nhiệm vụ được bảo đảm và ký quỹ công trình
      cấp 20. Hành trình tích hợp đạt cấp 20 và bản lưu cấp 15 cũ mở khóa Q16.
- [x] Mở khóa trạm y tế sau Q18 với chế tạo băng gạc lặp lại được, tiến trình
      được lưu và khả năng tương thích với bản lưu cũ đã hoàn thành.
- [x] Cho điều trị tại trạm y tế bằng một băng gạc, hồi tối đa 60 máu; tự dùng
      băng gạc ngoài trạm vẫn hồi 35 máu. Máy chủ xác thực vị trí, trạm, máu và
      vật tư; kiểm thử yêu cầu lặp và lưu qua đăng nhập với PostgreSQL tách biệt,
      cùng giao diện bằng dữ liệu giả. Chưa chơi thử với máy chủ thực.
- [x] Giữ hồ sơ nơi trú Q18 và bản ghi âm của người vận hành Q20 làm vật phẩm
      nhiệm vụ được bảo vệ, có thể đọc, bao gồm chuyển đổi các bước đã hoàn
      thành trước đó.
- [x] Hiển thị các điểm đánh dấu đường mòn Q19 đã lưu và sương mù trực quan
      cục bộ trên tuyến cao nguyên, cùng cảnh báo tầm nhìn không gây sát thương.
- [x] Cấp cho Q17 bộ sửa chữa miễn phí được bảo vệ, chỉ báo hư hại cầu được
      lưu, sửa chữa được xác thực và chuyển đổi cho các bản lưu cũ đang chờ sửa.
- [x] Cho phép trang bị áo cho mượn Q19 từ kho nhiệm vụ được bảo vệ và yêu cầu
      áo ấm cùng thức ăn và dây thừng được bảo vệ trước chuyến đi cao nguyên.
- [x] Cho phép dùng áo ấm tự chế tạo thay áo cho mượn trong Q19; công thức ở
      xưởng mở khóa khi Q19 mở ở cấp đảo 18.
- [x] Mở khóa công việc tuần tra của Duy ở cấp 20 và hiển thị anh ấy đi cùng
      người chơi trong Q23; chưa triển khai tuyến tuần tra độc lập và chiến đấu.
- [x] Bảo vệ cảm biến Q19 cho đến khi được lắp vào đầu đọc Q20, bao gồm khôi
      phục cho bản lưu cũ khi cảm biến chưa được lắp.
- [x] Yêu cầu một điểm đánh dấu bản đồ tại đầu mối qua vùng ngập Q16 và hiển
      thị đầu mối vùng trung tâm cùng các khám phá sau đó mà không chặn vùng
      bằng rào cản vật lý.
- [x] Thêm vách đá phía tây, khai thác mỏ, phương tiện hỗ trợ di chuyển, trạm
      quan sát, ghi chép thực địa/ống kính và khám phá bản đồ vùng. Nguyên mẫu
      có điểm đánh dấu và tương tác; khe vực vật lý/khôi phục sau khi ngã vẫn
      chưa hoàn thành.
  - [x] Yêu cầu cả hai giằng mỏ Q23 trước khi thu hồi lõi nguồn, ngăn bỏ qua
    trạm cốt truyện và bảo vệ thứ tự khai thác/khôi phục.
  - [x] Giữ hồi phục vật phẩm rơi, túi thất lạc và giới hạn túi trong unit
    survival; khe vực vật lý 3D vẫn cần nghiệm thu thiết bị/thế giới thật.
- [x] Thêm hướng dẫn bè/di chuyển, giải cứu An và Mai, trạm y tế, máy phát
      điện, lò nung/xưởng và tuyến tiếp tế. Bè Q14 di chuyển trong giới hạn,
      chặn đi bộ vào vùng đầm ngoài lối lên bè nhưng không có vật lý nước; máy phát điện chỉ
      có hướng dẫn điện đơn giản hóa. Trạm y tế đã hỗ trợ hồi máu bằng băng gạc,
      nhưng chưa có hệ thống điều trị tổng quát. Mai được thể hiện bằng NPC có
      hộ tống trực quan; trạm trung chuyển
      hỗ trợ gửi/rút đồ; lò nung có công thức thỏi sắt và kim loại tinh luyện
      lặp lại được và dùng chi phí xây dựng đã ghi trong tài liệu.
  - [x] Bổ sung hướng dẫn tuyến bè với khoảng cách còn lại; hiển thị trạng thái
    truyền tải giữa trạm trung chuyển và khoang thuyền hàng tại vị trí hợp lệ;
    giữ hướng dẫn hồi máu trạm/vật phẩm và các nút điều trị đã xác thực.
  - [x] Chuẩn hóa trạm y tế cho bản lưu sau Cấp 18 hoặc đã hoàn thành Q18, tránh
    mất công trình khi bản lưu cũ thiếu trường `structures`.
- [x] Thêm công thức, xác thực vị trí xây dựng, kho chứa và các mốc nhiệm vụ.
      Công thức xây dụng được tập trung trong catalog máy chủ/máy khách, các
      bước xây dựng xác thực vị trí và nguyên liệu, kho trạm tiếp tế/cargo
      có giới hạn chỗ và ký quỹ dự án được hiển thị cùng nút hủy hoàn trả.
      Đã kiểm thử vị trí, nguyên liệu, giới hạn kho và idempotency qua máy
      khách/PostgreSQL tách biệt.
- [x] Xác minh truyền tải tài nguyên theo nhu cầu và hiệu năng khi vùng có thể
      chơi mở rộng.
  - [x] Thêm profile render tự động cho thiết bị thấp/bình thường/cao, dựa trên
    bộ nhớ, số lõi và tùy chọn giảm chuyển động; điều chỉnh hardware scaling
    và độ phân giải nước. Đã kiểm thử 3 mức và build máy khách.
  - [x] Thêm ngân sách tài nguyên theo vùng mở (coastal, forest, cliff, center,
    harbor) và test mapping điểm/vùng; giới hạn mesh/tam giác/cold-load được
    định nghĩa để đo và truyền tải cảnh theo nhu cầu.

**Điều kiện nghiệm thu:** vật liệu thiết yếu có nguồn bảo đảm; mọi nhiệm vụ đều
có cơ chế thử lại/mốc; không tuyến đường, tài nguyên hoặc kết quả ngẫu nhiên
đơn lẻ nào chặn cốt truyện chính.

### Giai đoạn 6 — Lát cắt 4: Q21–Q29 (cấp 21–29)

- [x] Thêm nguyên mẫu Q21–Q29 theo thứ tự với vị trí, lựa chọn được lưu, vật
      liệu công trình được bảo đảm và ký quỹ cấp 25. Hành trình tích hợp đạt
      cấp 29; các hệ thống lối chơi dưới đây vẫn chưa hoàn chỉnh.
- [x] Thêm trồng cây tái tạo trong nhà kính, tưới nước và tăng trưởng theo thời
      gian hoạt động với mẫu vật nhiệm vụ và linh kiện tháp được bảo vệ, cùng
      các công tắc trại/tiền đồn được lưu và hướng dẫn ngắt an toàn tháp có kết
      quả xác định.
- [x] Lưu các bộ cách điện Q26 làm linh kiện được bảo vệ và tiêu thụ một bộ
      tại mỗi cột được xác thực; hiển thị các cột đã dựng và khôi phục vật tư
      cũ còn chờ sử dụng.
- [x] Tính tải, dòng và điện áp mạch điện một chiều đơn giản theo nguồn, công
      tắc, nhánh lỗi và tải thử Q30; ngắt khi quá ngưỡng và lưu kết quả. Kiểm
      thử trình duyệt xác nhận ngắt, tải lại và khôi phục. Chưa mô phỏng mọi
      thiết bị hoặc hình học dây điện.
- [x] Cho phép thay đổi chính sách tháp trước khi kích hoạt, yêu cầu mọi bước
      chuẩn bị Q29 mới áp dụng và khóa lựa chọn sau khi kích hoạt.
- [x] Xác thực ba nguồn bằng chứng của kho lưu trữ Q27 và cho phép đọc bản ghi
      cuối cùng của người vận hành sau khi phát hiện; việc so sánh không phải
      minigame.
- [x] Yêu cầu kiểm tra bốn vị trí diễn tập Q28 và lưu tối đa ba phân công tùy
      chọn, xác thực dân làng và vai trò trên máy chủ, đồng thời đặt họ tại vị
      trí trong lúc diễn tập. Công việc của NPC vẫn được mô phỏng.
- [x] Lưu bộ sửa chữa diễn tập được bảo vệ, thực thi cảnh báo theo thời gian
      hoạt động và yêu cầu người chơi đến vị trí sửa chữa đã chọn; khôi phục
      bộ dụng cụ cho các bản lưu cũ đủ điều kiện.
- [ ] Xây dựng tuyến mở khóa vùng trung tâm, tàn tích/tiền đồn, nhà kính, hệ
      thống điện, trạm thời tiết và chuỗi chuẩn bị bão thành lối chơi đầy đủ
      trong thế giới. Nhà kính và hướng dẫn điện là các mô phỏng đơn giản hóa.
  - [x] Khi lượt lên cấp 21 trở lên, lưu cờ `centralRegionUnlocked` để bản đồ
    vùng trung tâm và khám phá kế tiếp có thể nhận diện; các hệ thống tàn tích,
    trạm thời tiết và chuẩn bị bão vẫn tiếp tục nằm ngoài lát cắt này.
  - [x] Khôi phục `centralRegionUnlocked` cho bản lưu cấp 21+ trong hàm chuẩn
    hóa snapshot.
  - [x] Giữ vùng trung tâm dưới cờ snapshot, với trạm điện, nhà kính và tàn tích
    đã có trong world layout; chuỗi bão/trạm thời tiết vẫn cần Playwright/live.
- [x] Triển khai mọi lựa chọn cốt truyện đã ghi nhận mà không khiến nhiệm vụ
      chính loại trừ lẫn nhau hoặc có thể thất bại vĩnh viễn.
  - [x] Giữ các lựa chọn Q14/Q24/Q29 và chính sách tháp dưới cờ trạng thái
    được lưu, xác thực lựa chọn hợp lệ và không xóa công việc NPC độc lập.
  - [x] Khóa lựa chọn cứu An/pin, sinh thái và chính sách tháp sau khi đã chọn;
    thao tác khác giá trị bị từ chối thay vì ghi đè tiến trình đã khóa.
- [x] Thực thi quy tắc bảo vệ cấp 1–29 trong mọi lệnh API liên quan.
  - [x] Dùng guard cấp thống nhất cho patrol cấp 20 và water filter cấp 5;
    recipe/cầu/vùng bản đồ cũng có kiểm tra cấp hoặc quest hiện có.
  - [x] Chặn mục tiêu sau khi lên cấp trước khi đạt cấp đảo yêu cầu, gồm các
    mục xưởng đóng tàu và thuyền sau cấp 30.
- [x] Rà soát tiến trình/kinh tế Q01–Q29 bằng ba tuyến PostgreSQL tách biệt,
      không dùng giao dịch: cứu An/pin, hai lựa chọn thời tiết, áo tự chế/mượn,
      mang lõi/xe, hai lựa chọn sinh thái và cả ba chính sách tháp. Cả ba
      tuyến lên cấp 29; thử thay chính sách ở Q30 yêu cầu chuẩn bị bổ sung
      trước khi kích hoạt. Đây là ba tổ hợp đại diện, không phải mọi tổ hợp.
      Các nguyên liệu đặc biệt cho Q15/Q19/Q20/Q24–Q26 được cấp qua bước
      nhiệm vụ; gỗ, sợi và đá còn phải thu thập/chế biến. Nhật ký, linh kiện
      và các khoản ký quỹ được kiểm tra lưu/tiêu thụ trong hành trình.
      Số lần thu thập nút tài nguyên theo tuyến áo tự chế (không tính vật tư
      nhiệm vụ): Q01–Q05 `11, 0, 0, 8, 46`; Q06–Q10 `0, 0, 0, 0, 45`;
      Q11–Q15 `0, 20, 0, 16, 28`; Q16–Q20 `0, 31, 0, 16, 22`;
      Q21–Q25 `28, 0, 6, 7, 20`; Q26–Q29 `7, 0, 0, 0`. Tuyến này gồm
      một số thao tác phụ và không chứng minh mức tối ưu. Q05, Q10, Q17
      và Q21 có nhiều lần lặp; nên ưu tiên kiểm tra nhịp và cân nhắc chế
      tạo theo lô khi cân bằng sau chơi thử.
      Đường đi thẳng và đồng hồ kiểm thử là mô phỏng; 13,8 phút Q01–Q05
      không phải thời gian chơi thực. Chưa đủ bằng chứng khẳng định mục tiêu
      45–60 phút hoặc 16–20 giờ, cũng chưa xác nhận mọi tổ hợp lựa chọn.
      Có thể chạy lại thống kê bằng `ECONOMY_AUDIT=1` với kiểm thử tích hợp.

**Điều kiện nghiệm thu:** mọi kết quả Q21–Q29 đều hoàn thành được trong PvE;
không yêu cầu PvP, giao dịch giữa người chơi hoặc khoảng thời gian đăng nhập
theo thời gian thực.

### Giai đoạn 7 — Lát cắt 5: bến cảng Q30 và chợ an toàn

- [x] Thêm cảnh báo nguyên mẫu Q30, lựa chọn chính sách vận hành, kiểm tra
      tháp, ký quỹ công trình cấp 30 và nâng cấp đã xác nhận. Q30 vẫn hoạt
      động trong khi các hệ thống thế giới chưa hoàn chỉnh. Việc xây xưởng
      đóng tàu, bến cảng và thuyền được thể hiện trực quan trên đảo; hành
      trình hướng dẫn có thể lái trong cảnh đảo hoặc ở chế độ xem bản đồ 3D
      riêng.
- [x] Thêm hành trình hướng dẫn được máy chủ xác thực với thủy thủ đoàn, đồ
      tiếp tế, chướng ngại vật, hành trình trở về, tiến trình được lưu và điều
      khiển tám hướng bằng bàn phím. Vị trí tiến theo các bước được xác nhận;
      các lệnh lưới cũ vẫn được hỗ trợ. Hành trình đi có thể dừng tại bến cảng
      và khởi động lại mà không tiêu thụ bộ tiếp tế thứ hai hay mất hàng hóa.
- [x] Cấp cho thuyền chở hàng một khoang chứa được lưu, giới hạn sức chứa,
      với việc xếp và dỡ hàng tại bến được máy chủ xác thực; khoang vẫn bị
      khóa khi ở ngoài biển.
- [x] Hiển thị thuyền hướng dẫn, bến cảng phía đông và chướng ngại vật hành
      trình trong cảnh đảo. Máy chủ từ chối di chuyển và hành động trên đảo
      khi đang đi thuyền; máy khách tiếp tục từ vị trí đảo đã lưu sau khi cập
      bến. Một kiểm tra trình duyệt với dữ liệu khởi tạo sẵn đã bao phủ việc
      lái, tải lại, dừng và khởi động lại với hàng hóa được giữ nguyên. Cập
      nhật di chuyển lấy khóa hàng trạng thái; cần đo tải cơ sở dữ liệu khi có
      nhiều người chơi đồng thời.
- [x] Triển khai mở khóa xưởng đóng tàu, thuyền chở hàng cơ bản, thuyền tuần
      tra và một hành trình ngắn có hướng dẫn thành lối chơi đầy đủ trong thế
      giới; lên và xuống thuyền là chuyển trạng thái, không phải di chuyển vật
      lý. Chuyến hướng dẫn có thêm chế độ quán tính arcade tùy chọn; thao tác
      lên/xuống tàu và sóng nước vẫn chưa được mô phỏng vật lý.
  - [x] Tính tăng tốc, lực cản, bẻ lái, phanh và ảnh hưởng gió đơn giản ở máy
    chủ; lưu hướng/tốc độ, kiểm tra đoạn di chuyển và dừng trước nguy hiểm.
    Kiểm thử máy chủ đi khứ hồi và trình duyệt với PostgreSQL cô lập. Chế độ
    lái theo hướng cũ vẫn là mặc định để giữ tương thích.
  - [x] Vật tư cảng không tự dựng xưởng; bước xây xưởng và tàu tuần tra tiêu
    thụ vật liệu riêng và được xác thực trước chuyến biển.
  - [x] Yêu cầu `shipyard` trước thuyền chở hàng và thuyền tuần tra, đồng thời
    chặn mục thuyền/xưởng trước khi hoàn tất lên cấp 30.
  - [x] Chuẩn hóa bản lưu cũ có `q30_shipyard` thành công trình
    `shipyard` và `q30_depart`/`q30_patrol` thành `patrol_boat`.
- [x] Triển khai đăng bán, ký quỹ, mua, hủy, hết hạn và hoàn trả trên chợ
      bằng giao dịch cơ sở dữ liệu và khóa chống trùng lặp. Nếu túi đầy, tin
      đăng giữ vật phẩm cho đến khi có thể nhận. Q30 hiển thị hướng dẫn đăng
      bán/hủy và xử lý thử lại hoặc khoản hoàn trả đang được giữ.
- [x] Yêu cầu cả hai tài khoản đạt ngưỡng cấp 30 đã ghi trong tài liệu và hoàn
      thành hành trình hướng dẫn; hiển thị xác nhận ranh giới bảo vệ.
- [x] Thêm trạng thái hiện diện trong phòng bến cảng Socket.IO và cầu tàu 3D
      dùng chung cơ bản với chuyển động nhân vật đại diện được máy chủ xác thực, không
      chuyển quyền quyết định vật phẩm/tiền tệ sang kênh thời gian thực. Hình
      ảnh tạm và vị trí trong bộ nhớ trên một phiên bản chưa tạo thành thế giới
      bến cảng sẵn sàng cho bản phát hành.

**Điều kiện nghiệm thu:** kiểm thử mua/hủy/hết hạn đồng thời chứng minh tiền
tệ và vật phẩm không bị nhân đôi hay mất; tài khoản chưa đủ cấp không thể giao
dịch hoặc bị tấn công.

### Giai đoạn 8 — Xác minh MVP và phát hành theo giai đoạn

- [x] Chạy kiểm thử đơn vị, tích hợp PostgreSQL, API và hành trình Playwright.
      Lần kiểm tra gần nhất: 115 kiểm thử máy khách, 142 kiểm thử đơn vị máy
      chủ, 70 kiểm thử tích hợp PostgreSQL tách biệt và hai kiểm thử API
      trạng thái đều đạt. Đã kiểm tra một số thao tác giao diện bằng Playwright
      với trạng thái giả. Bảy kiểm thử Playwright
      dùng API giả đã đạt, gồm nhãn tên, xoay camera, bàn phím hành trang,
      mở túi Q01, đồng bộ thu thập và hội thoại EX07/EX10. Một kiểm thử Playwright dùng
      tài khoản mới và PostgreSQL
      tách biệt đã hoàn thành Q01 qua giao diện: mở túi, chọn trại, nhóm bếp,
      thu thập nguyên liệu, chế rìu, dựng mái trú và nghỉ; tiếp tục hoàn thành
      Q02–Q09, cứu Linh và Duy, chuẩn bị bão, dựng trạm chỉ huy, hoàn thành
      tuyến suối, vườn và đánh dấu đường; hoàn thành Q10, gồm thu vật tư,
      nấu/cất thức ăn, xử lý nguy cơ động vật, góp dự án, xây nhà và mở rộng
      vườn; tiếp tục hoàn thành Q11–Q18, gồm khảo sát vách đá, trạm quan sát,
      cứu An, máy phát, đánh dấu bản đồ, cầu và cứu Mai; xác nhận Q19. Lượt
      Q01–Q18 mất khoảng 34,8 phút. Vite ghi cảnh báo proxy WebSocket
      `ECONNRESET`/`EPIPE` khi tải lại; lượt chơi vẫn đạt, nhưng cần xem xét
      riêng trên môi trường triển khai.
      Q11–Q25 và EX10 cũng đã chạy qua trình duyệt, Socket.IO và máy chủ thực
      với các bản lưu chuẩn bị sẵn; riêng Q11–Q25 được cấp sẵn vật liệu nên
      không xác nhận vòng lặp thu thập hay một hành trình liên tục từ Q01.
      Sau đó một lượt Playwright dùng tài khoản mới và PostgreSQL cô lập đã
      hoàn thành Q01–Q30 trong 3,6 giờ, không bổ sung vật liệu hay sửa bản lưu;
      Q30 và `campaignCompleted` vẫn hoàn thành sau tải lại. Bài thử có tải lại
      và thử lại xung đột, không thay thế chơi thử thủ công hoặc đo nhịp độ MVP.
      Hành trình phát hiện và kiểm thử lại các sửa
      lỗi: bấm mục tiêu mặc định không khởi động tự đi, thiếu chỉ dẫn nguyên
      liệu cho dây/ván/vải, và ưu tiên nhầm nguồn khác ở gần thay vì nguồn
      được chỉ dẫn. Một kiểm thử Playwright giả lập cũng tái hiện và xác nhận
      sửa trường hợp heartbeat cập nhật phiên bản trong thanh thu thập: lệnh
      dùng phiên bản mới nhất đã nhận thay vì phiên bản khi bắt đầu thao tác.
      Việc này chưa loại trừ mọi xung đột đồng thời giữa các yêu cầu.
  - [x] Thêm script `test:smoke` tại server để gom các suite tích hợp chợ,
    realtime, hồi máu/vật tư và ký quỹ thành một lệnh kiểm thử nhanh.
- [x] Đo hiệu năng trình duyệt/thiết bị mục tiêu và xác thực hồ sơ kích thước/
      giấy phép tài nguyên.
      Mẫu tham khảo ở hang Tây, bản dựng phát hành với dữ liệu giả, Electron
      Chrome 150, DPR 2: 120 FPS, p95 9,3 ms, 55 lệnh vẽ và 176.833 tam giác.
      Một lượt tải cảnh trại giả lập yêu cầu 69 tài nguyên dưới `/models/`,
      tổng 11.029.057 byte chưa nén; lớn nhất là hươu (3.288.813 byte) và cây
      chuối (1.916.228 byte). Server giả lập không nén: số này không phải tổng
      tải trang sau nén. Bản dựng chứa tệp giấy phép/ghi công của 13 gói mô hình,
      nhưng chưa đối chiếu giấy phép từng mô hình với nguồn gốc hoặc yêu cầu phân
      phối. Chưa đo thiết bị cấu hình thấp nhất hoặc rà soát đầy đủ tài nguyên.
  - [x] Thêm profile chất lượng cục bộ và kiểm thử ba mức cấu hình máy khách;
    benchmark thiết bị/mô hình thực vẫn chưa hoàn thành.
  - [x] Thêm audit asset tự động kiểm tra từng thư mục mô hình có
    LICENSE/License/ATTRIBUTION và đếm số GLB/GLTF trước phát hành.
  - [x] Mở rộng audit asset với tổng byte, số GLB/GLTF và danh sách license cho
    từng pack, hỗ trợ `--json`; thêm ngân sách FPS/p95/draw-call/tam giác cho
    low/balanced/high và unit test vi phạm.
- [ ] Thêm kiểm tra CI, thẻ container bất biến, tác vụ di chuyển lược đồ, kiểm tra sơ bộ
      trên môi trường thử nghiệm và kết nối triển khai Argo CD theo quy ước GitOps hiện có.
  - Đã chuẩn bị workflow phát hành thủ công, hai image và manifest GitOps/dev
    với PreSync migration; chưa build container hoặc triển khai/nghiệm thu live.
    Tag SHA cần chính sách bất biến hoặc digest để đảm bảo không bị ghi đè.
  - [x] Thêm workflow GitHub Actions kiểm tra lint/test/build máy khách và
    unit/build máy chủ khi push hoặc pull request.
  - [x] Thêm healthcheck liveness/readiness cho server và healthcheck container
    trong Compose; client phụ thuộc server ở trạng thái healthy.
- [ ] Xác minh nhật ký/số liệu, sao lưu/khôi phục, xử lý bí mật và quay lui.
  - [x] Thêm Dockerfile cho server/client, compose PostgreSQL + hai dịch vụ,
    kiểm tra cấu hình runtime PostgreSQL/PORT/rate limit, script sao lưu và
    khôi phục PostgreSQL. `docker compose config` đạt; build image chưa chạy
    vì Docker daemon không hoạt động trong môi trường hiện tại.
  - [x] Thêm release-check CI cho Compose, cú pháp shell, audit asset và quét
    secret; thêm script `test:campaign` để khởi chạy harness Playwright live.
  - [x] Thêm workflow CI kiểm tra máy khách và máy chủ; migration/package đã
    có lệnh chạy và hiển thị trong server package.
  - [x] Thêm wrapper migration/rollback PostgreSQL, xác nhận rollback bắt buộc
    và nhãn image Compose dùng `IMAGE_TAG` thay cho thẻ không bất biến.
  - [x] Bảo vệ sao lưu bằng tập tin SHA-256 và bắt buộc xác nhận
    `RESTORE_CONFIRM=YES` cùng checksum khi khôi phục PostgreSQL.
- [x] Thực hiện một lượt chơi Q01–Q30 hoàn chỉnh và ghi nhận lỗi trước beta.
      Playwright với tài khoản mới trên PostgreSQL cô lập đã đi hết tuyến trong
      3,6 giờ, hoàn thành chuyến biển và xác nhận `campaignCompleted` sau tải
      lại. Bài thử tự động tải lại và thử lại xung đột; kết quả không xác nhận
      các cơ chế còn nguyên mẫu hay thay thế chơi thử thủ công.
  - [x] Chỉ hoàn thành Q30 và lưu `campaignCompleted` sau khi tới đích rồi
    quay về; mở lại bản lưu bị đánh dấu hoàn thành quá sớm.
  - [x] Bổ sung lùi, trôi chậm và phanh hai chiều cho chế độ lái quán tính
    arcade; va chạm khi lùi được kiểm tra trên máy chủ. Đã kiểm thử điều khiển
    qua trình duyệt và tuyến khứ hồi; chưa mô phỏng sóng hay thủy động lực học.
  - [x] Thêm quán tính trượt ngang khi bẻ lái, giảm trượt khi phanh và lưu
    trạng thái phía máy chủ. Kiểm thử trình duyệt bao gồm tải lại khi đang
    trôi; không thay thế mô phỏng nước đầy đủ.
  - [x] Bổ sung tuyến bè, lặn nông, lặn lại và kéo bè về bến cho Q22. Kiểm
    thử trình duyệt với bản lưu Q22 khởi tạo sẵn trên PostgreSQL cô lập đã
    đi tới rạn, lặn, kéo về, lặn lại và giao bộ điều hướng; ba tuyến tích hợp
    Q01–Q30 trên PostgreSQL cô lập cũng đạt.
  - [x] Thêm tăng tốc và trôi chậm cho điều khiển bè thủ công; dừng khi mất
    tiêu điểm hoặc đổi trạng thái và giữ đường tự đi cũ. Đây là quán tính phía
    máy khách, chưa mô phỏng nước hoặc kiểm tra quán tính trên máy chủ.
  - Lượt Playwright live trước đó tạo tài khoản, hoàn thành Q01–Q10 và dừng
    ở Q11 sau khoảng 58 phút khi tự đi vào vùng gây ngã phủ lên mục tiêu.
    Đã dời vùng nguy hiểm, cho đường tự đi tránh vùng khi Q11 chưa được bảo
    đảm và kiểm tra bản lưu cũ nằm trong vùng; sau sửa, tiếp tục cùng tài khoản
    qua giao diện tới mốc nâng cấp cấp 30. Lần đó Q30 bị đánh dấu hoàn thành
    quá sớm, nên không chứng minh đã hoàn thành chuyến biển; lỗi đã được sửa.
    Tiếp tục cùng tài khoản qua trình duyệt tự động: thu vật liệu, dựng xưởng,
    bến và hai tàu, chọn thủy thủ và đi tới đích rồi về bến. Sau tải lại, Q30 hoàn thành
    và `campaignCompleted` được lưu. Có xung đột khi thu vật liệu, xẻ ván và
    lái tàu; đã tải lại và tiếp tục từ trạng thái lưu.
    Q22 của lượt này được chơi trước khi bổ sung yêu cầu bè/lặn.
    Ở Q14, đã sửa
    đường tiếp cận bến bè và kiểm thử đường đi, giới hạn vùng nước và thoát
    bản lưu cũ. Có xung đột trạng thái thực tế ở
    Q13, khi xẻ ván Q14 và Q17, và khi thu thập/chế dây Q17; tải lại rồi
    tiếp tục thành công. Q19 tiếp tục gặp xung đột khi thu thập và đánh dấu;
    đã tải lại rồi hoàn thành; Q20 cũng gặp xung đột tương tự và hoàn thành
    sau khi thử lại. Q23, Q25 và Q27 cũng gặp xung đột và tiếp tục sau tải lại.
    Một lượt
    tài khoản mới hoàn thành Q01–Q15 và dừng ở Q16 khi tự đi gặp An.
    Đã sửa trường hợp bấm tự đi trước khi cảnh sẵn sàng và kiểm thử lại tuyến
    Q16 bằng bản lưu cô lập. Hai nhánh
    cứu hộ Q14 cũng đã đạt kiểm thử trình duyệt cô lập sau khi sửa tầm tiếp cận.
    Lượt khác dùng bản lưu chuẩn bị sẵn từ Q11 đã qua Q16 và Q22, sau đó hết
    thời gian 20 phút khi đang trở về bảng kế hoạch Q23. Kiểm thử riêng tuyến
    từ tiền tiêu về bảng kế hoạch Q23 đã đạt. Lượt chuẩn bị sẵn chạy lại đã
    hoàn thành Q11–Q25. Lượt tài khoản mới sau sửa hoàn thành Q01–Q10 nhưng
    dừng khi đổi sang cuốc ở Q11 do xung đột trạng thái; bài thử đã được cập
    nhật để xử lý xung đột này. Một kiểm thử riêng
    dùng bản lưu Q25 chuẩn bị sẵn, bổ sung vật liệu và công trình cấp thấp, đã
    hoàn thành Q25–Q30 và chuyến biển; không thay thế lượt tài khoản mới.
    Lượt tài khoản mới sau cùng đã hoàn thành toàn tuyến như ghi ở trên.

**Điều kiện phát hành:** các tiêu chí nghiệm thu MVP trong `MVP.md` đều đạt,
bao gồm mục tiêu tiến trình 16–20 giờ, quy tắc sinh tồn/ngoại tuyến, bảo vệ
theo cấp, tính toàn vẹn giao dịch và hiệu năng trình duyệt đã đo.

## 4. Chiến lược kiểm thử

- **Đơn vị:** chuyển trạng thái nhiệm vụ, tính toán sinh tồn, xác thực công
  thức, sức chứa túi đồ, quy tắc bảo vệ và hành vi chống trùng lặp.
- **Tích hợp:** chuyển đổi dữ liệu và giao dịch TypeORM với PostgreSQL; vòng đời tài
  khoản/phiên; ảnh chụp trạng thái khi kết nối lại; giao dịch chợ đồng thời.
- **Máy khách:** thiết lập/dọn dẹp cảnh, tầm tương tác, tiêu điểm đầu vào và lỗi
  tải có thể khôi phục.
- **Đầu cuối:** trước tiên Q01–Q05, sau đó một hành trình cho mỗi lát cắt,
  cuối cùng Q01–Q30.
- **Hiệu năng:** bản dựng phát hành trên trình duyệt mục tiêu và thiết bị được
  hỗ trợ có cấu hình thấp nhất; theo dõi tải nguội, FPS/thời gian khung hình,
  lệnh vẽ, số tam giác và bộ nhớ.
- **Kiểm tra tài nguyên:** các tệp bắt buộc tồn tại, GLB tải được, ghi nhận
  nguồn/giấy phép và các bundle vùng nằm trong giới hạn đã đo.

## 5. Định nghĩa hoàn thành cho mỗi lát cắt

1. Tiêu chí nghiệm thu có thể kiểm thử và được chứng minh trong bản dựng đang chạy.
2. Máy chủ quyết định trạng thái được lưu/bảo vệ.
3. Lỗi rõ ràng và có thể khôi phục; không có phương án dự phòng giả dạng thành công.
4. Hành vi lưu/kết nối lại và thử lại có kiểm thử hồi quy.
5. Tài liệu liên quan dành cho người dùng và ghi nhận nguồn tài nguyên được cập nhật.
6. Bản dựng, kiểm tra kiểu và kiểm thử có mục tiêu đều đạt; không hoàn tác thay
   đổi không liên quan trong cây làm việc.

## 6. Rủi ro và biện pháp kiểm soát

| Rủi ro | Biện pháp kiểm soát |
| ------ | ------------------- |
| Tài liệu/tài nguyên trò chơi hiện có chưa được ghi nhận cùng kho mã cha | Giữ thay đổi trong kho mã trò chơi lồng nhau; xem trạng thái Git của nó trước khi ghi nhận. |
| Phạm vi mở rộng sang cả 30 cấp trước khi vòng lặp cốt lõi hoạt động | Đặt điều kiện cho từng giai đoạn; hoàn thành Q01–Q05 làm lát cắt dọc nội dung đầu tiên. |
| Máy khách báo cáo tiến trình hoặc tài nguyên giả mạo | Xác thực ý định và quyền sở hữu ở phía máy chủ; thực hiện giao dịch và lưu trước khi xác nhận. |
| Kết nối lại lặp lại phần thưởng/giao dịch | Yêu cầu khóa yêu cầu/chống trùng lặp và kiểm thử thử lại/đồng thời. |
| Thời gian tải/hiệu năng 3D suy giảm | Đo ở Lát cắt 0 và sau mỗi lần tăng vùng/nội dung; truyền tải tài nguyên theo vùng. |
| Bí mật cục bộ/bản phát hành bị lộ vào mã nguồn | Chỉ dùng mẫu môi trường; không đưa `.env` và dữ liệu bí mật vào Git. |
| PostgreSQL của Homebrew chứa dữ liệu không liên quan | Chỉ tạo cơ sở dữ liệu dự án được chỉ định nếu chưa có; không bao giờ drop, đặt lại hoặc truncate cơ sở dữ liệu hiện có. |

## 7. Thứ tự triển khai trước mắt

1. Tạo kế hoạch này và thiết lập quy ước ignore/cấu hình riêng của dự án.
2. Dựng khung máy khách React/Babylon và máy chủ NestJS/TypeORM.
3. Kết nối máy chủ với cơ sở dữ liệu PostgreSQL cục bộ được chỉ định thông qua
   cấu hình môi trường và xác minh khả năng sẵn sàng/chuyển đổi dữ liệu.
4. Bàn giao cảnh Lát cắt 0 đầu tiên có thể chơi và nền tảng tình trạng/dữ liệu
   của phía máy chủ.
5. Thêm lưu trạng thái tài khoản/phiên, rồi triển khai Q01–Q05 xuyên suốt.

Không bắt đầu PvP, cấp 31–50, Redis, Colyseus hoặc tách dịch vụ cho đến khi
một điều kiện nghiệm thu MVP hoặc điểm nghẽn bản phát hành đã đo đòi hỏi.
