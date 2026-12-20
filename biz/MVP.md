# Phạm vi MVP — từ Cấp Đảo 1 đến 30

## Mục tiêu

MVP chứng minh được bốn điều:

1. Vòng lặp sinh tồn và xây dựng đủ vui để người chơi muốn quay lại.
2. Tiến trình Cấp Đảo 1–30 có thể đi qua mà không cần cày lặp hoặc mua vật phẩm.
3. Trò chơi 3D ít đa giác chạy ổn định trong trình duyệt mục tiêu.
4. Trực tuyến từ đầu hoạt động an toàn: tài khoản, lưu tiến trình, kênh thế giới, bạn bè, tin nhắn và giao dịch ở Cấp 30.

**MVP không phải toàn bộ trò chơi cấp 50.** Hải chiến PvP, chiếm đảo người chơi, hạm đội lớn và liên minh thuộc giai đoạn sau.

Stack khởi điểm được mô tả ở [TECHNICAL.md](./TECHNICAL.md): Vite/React, Babylon.js, NestJS, Socket.IO, auth do trò chơi quản lý, TypeORM, PostgreSQL và Kubernetes/GitHub Actions/Argo CD. Colyseus chưa bắt buộc cho MVP.

## Định hướng mở rộng đảo và cốt truyện

> Định hướng đã được duyệt, nhưng **không đồng nghĩa các tính năng đã hoàn thành**.
> Mục này bổ sung cho tuyến Q01–Q30 hiện có, không thay thế tiến độ đã lưu.
> Cần đối chiếu và cập nhật [GAMEPLAY.md](./GAMEPLAY.md),
> [QUESTS_MVP.md](./QUESTS_MVP.md), [SYSTEMS.md](./SYSTEMS.md) và kế hoạch
> triển khai khi thực hiện từng hệ thống. Đã có nền đảo mở rộng, hồ nông,
> câu cá tại hồ và bờ biển, cùng các bước đầu EX01–EX05 và EX09; các hệ thống
> còn lại chưa hoàn thành và hành trình mới chưa được chơi thử đầy đủ.

### 1. Hòn đảo có hình dạng và câu chuyện riêng

**Định hướng:** diện tích đất đi lại được khoảng **4 lần** đảo hiện tại, không
phải tăng bốn lần cả chiều dài lẫn chiều rộng. Có thể bắt đầu khảo sát bằng
khung bao khoảng 360 × 260 m so với khung 180 × 130 m hiện được mô tả, nhưng
diện tích đất thực tế phải đo sau khi tạo bờ biển không đều; các số này không
phải kích thước đã chốt. Giữ khoảng cách đi từ điểm đáp tới nước, vật liệu
cơ bản và trại đủ gần; phần diện tích tăng thêm dành cho tuyến khám phá, không
chỉ kéo giãn đường đi cũ.

- Bờ biển có vịnh, mũi đất và bãi cát nối bằng đường mòn; không dùng đường
  viền tròn hoặc hình elip đơn giản. Từ trên cao, các vùng vẫn đọc được và có
  mốc nổi bật giúp định hướng.
- Dải cát vàng ven mép đảo chuyển dần sang thảm cỏ. Nước biển xanh ngọc ở
  vùng nông, xanh đậm hơn ngoài khơi; sóng nhẹ đưa các vệt bọt trắng đứt
  quãng vào bờ. Đây là định hướng hình ảnh, không làm thay đổi luật di chuyển.
- **Đông:** bãi đáp, rừng dừa, vịnh cá và bến tàu. **Tây:** vách núi nhiều
  tầng, lối leo an toàn, mỏ lộ thiên và cửa hang. **Nam:** rừng ẩm, đầm,
  dược liệu và đất trồng. **Bắc:** rừng lá kim, sương và cao nguyên.
  **Trung Tâm:** rừng cổ, hồ nước ngọt nhỏ, di tích và Trạm Khí Tượng.
- Hồ ở Trung Tâm nối với suối về phía trại; có bờ tiếp cận rõ ràng, điểm câu
  cá và một lối đi an toàn. Đầm ở Nam vẫn là địa điểm cứu An của Q14, không
  gộp hai địa điểm làm một.
- Hang đá Tây có cửa hang nhận biết từ đường mòn, một nhánh nông chứa đá và
  quặng sắt, một nhánh sâu có thú hoang và tài nguyên hiếm. Bảng cảnh báo,
  ánh sáng và đường quay ra giúp người chơi đánh giá nguy hiểm trước khi vào.
  Không yêu cầu vào hang để lấy quặng sắt cho Q04: mỏ lộ thiên vẫn tồn tại.
- Đường vòng, cầu và dây neo mở thêm lựa chọn; không dùng vách dựng đứng hay
  một con thú để khóa đường duy nhất đến nhiệm vụ chính. Tài nguyên cơ bản
  luôn có ở gần cả bốn vùng đáp.

**Dấu vết trên đảo:** những người vận hành trạm cũ từng theo dõi mực nước hồ,
đặt mốc ngoài cửa hang và ghi nhận động vật đổi tuyến đi khi có tiếng máy.
Các manh mối này giải thích lịch sử khảo sát, không chứng minh tháp tạo bão
hay biến động vật thành quái vật. Động vật phản ứng với sự xâm nhập và nơi
ở của chúng; người chơi có thể quan sát, tránh né hoặc tự vệ.

### 2. Thiên nhiên, sinh vật và tài nguyên

| Thành phần | Đề xuất cho MVP | Vai trò khám phá |
|---|---|---|
| Cây | Dừa ven biển, cây lá rộng ở rừng ẩm, thông ở cao nguyên, tre và cây ăn quả gần nước | Nhận biết từng vùng; cây chặt được cho gỗ, lá, quả hoặc sợi phù hợp. Mỗi loại có hình dáng khác nhau và hồi theo thời gian hoạt động. |
| Thú hiền | Thỏ và hươu đi kiếm ăn, chạy khi người chơi tới gần | Quan sát, dấu chân và nguồn thức ăn tùy chọn; không cản nhiệm vụ chính. |
| Thú phòng vệ | Heo rừng ở rừng và gấu hang ở nhánh sâu | Tấn công khi bị áp sát lãnh địa hoặc khi bị tấn công; có cảnh báo và đường tránh. |
| Chim | Chim ven hồ và chim rừng bay, đậu, phát tiếng | Tạo sức sống và gợi ý nguồn nước; không bắt buộc săn chim trong MVP. |
| Cá | Cá nước ngọt ở hồ/suối và cá ven biển | Câu tại điểm thích hợp, chế biến thành thức ăn; không cần lịch đăng nhập hay thời tiết hiếm. |
| Tài nguyên hiếm | Da dày và móng thú từ thú nguy hiểm; khoáng vật hiếm trong hang | Dùng cho trang bị hoặc đồ nâng cấp **tùy chọn**. Không yêu cầu rơi ngẫu nhiên để qua Q01–Q30. |

Tài nguyên, cá và thú có nguồn hồi có giới hạn theo thời gian chơi hoạt động;
con số cụ thể cần cân bằng qua chơi thử. Không thiết kế chuỗi nhiệm vụ khiến
người chơi phải săn cạn động vật. Vật phẩm hiếm được thông báo là phần thưởng
có thể nhận, không hứa chắc mỗi lần nếu chưa chốt tỉ lệ; không bán vật phẩm
nhiệm vụ được bảo vệ.

### 3. Cốt truyện bổ sung theo từng chặng

1. **Cấp 1–5 — Một hòn đảo không yên:** sau khi cứu Linh, người chơi thấy dấu
   cào gần thùng cứu hộ và một vệt nước ngọt chảy về trại. Linh cho rằng dấu
   vết liên quan tới người vận hành cũ, nhưng chưa đủ bằng chứng. Nhóm học
   quan sát, tránh lãnh địa thú và dùng quặng lộ thiên để sửa máy thu.
2. **Cấp 6–10 — Sống cùng khu rừng:** Duy nhận ra con đường tới hồ từng là
   tuyến khảo sát. Một bữa cá và rau giúp cả nhóm bớt phụ thuộc vào túi cứu
   hộ. Người chơi bắt đầu giao việc tự nguyện, dựng vườn và đánh dấu tuyến
   thu thập an toàn; tiếng động và thức ăn bị bỏ lại giải thích vì sao thú
   xuất hiện gần trại.
3. **Cấp 11–15 — Vách đá và dòng nước:** tại cửa hang Tây, Duy tìm thấy mốc
   đo và ghi chú về mực nước, còn An nhận ra các loài trong hang dùng hồ làm
   nguồn nước. Khám phá hang là tuyến phụ, song song với trạm quan sát và
   cuộc cứu An; cứu An và lấy pin vẫn có thể thực hiện theo cả hai thứ tự.
4. **Cấp 16–20 — Chăm sóc và phục hồi:** An muốn phục hồi các luống cây bản
   địa; Mai muốn dự trữ vật tư sơ cứu sau các chuyến đi. Họ đề xuất công việc
   phù hợp, không tự ý lấy công cụ hay thay đổi khu trại của người chơi.
   Hồ sơ và cảm biến vẫn dẫn tới sự thật về lỗi hiệu chỉnh của trạm.
5. **Cấp 21–30 — Cộng đồng và trách nhiệm:** các quan sát động vật, mực nước
   và dấu vết khảo sát làm phong phú cuộc thảo luận về tháp. Ba lựa chọn cứu
   hộ, bảo tồn và cân bằng vẫn hợp lệ; các nhiệm vụ phụ chỉ bổ sung hội thoại,
   phần thưởng và bối cảnh, không khóa lựa chọn hay kết thúc. Vân vẫn phản hồi
   tín hiệu ở cấp 30 và mở tuyến biển cùng chợ theo luật hiện tại.

### 4. Nhiệm vụ khám phá mới

Các mã `EX01`–`EX10` dưới đây là **mã đề xuất riêng** để đánh giá, không thay
thế ID hoặc mục tiêu đã lưu của Q01–Q30. Nhiệm vụ phụ mở theo điều kiện trong
bảng, có thể bỏ qua hoặc làm lại sau; thưởng một lần, ghi điểm lưu theo
từng bước đã xác nhận. Nói chuyện lần đầu không tiêu thụ vật liệu. Không nhiệm
vụ nào yêu cầu người chơi khác, một lần rơi hiếm, hay đăng nhập đúng giờ.

| Mã / mở | Diễn biến và mục tiêu | Kết quả / thưởng đề xuất |
|---|---|---|
| **EX01 — Dấu chân sau mưa**; sau Q03 | Linh chỉ dấu chân gần thùng cứu hộ → quan sát hai dấu vết từ vị trí an toàn → đánh dấu vùng thú trên bản đồ → báo lại Linh. | Lời thoại về khu rừng, dấu cảnh báo trên bản đồ và ít vật liệu cơ bản. |
| **EX02 — Bờ nước đầu tiên**; sau Q06 | Duy hoặc bảng kế hoạch gợi ý theo suối → tới bờ hồ bằng lối an toàn → đánh dấu bờ và đường về → kiểm tra nước. Nếu chưa cứu Duy, dùng ghi chú trên bảng. | Mốc hồ và gợi ý câu cá; không thay thế nguồn nước Q02. |
| **EX03 — Bữa cá đầu tiên**; sau EX02 và Q06 | Chế tạo cần câu cơ bản → câu một cá thường tại hồ hoặc bờ biển → nướng cá ở bếp → chia bữa ăn hoặc giữ phần của mình. Điểm câu luôn có nguồn cá thường hồi lại. | Công thức cá nướng, một ít vật liệu câu và hội thoại cộng đồng; cả hai lựa chọn đều hoàn tất. |
| **EX04 — Người bạn đồng hành**; sau Q08 | Duy đề xuất một tuyến gần trại → người chơi giao rìu hoặc cuốc phù hợp và chọn thu gỗ hoặc đá → theo dõi một lượt làm việc → nhận sản phẩm tại kho. | Hướng dẫn giao việc, trả lại công cụ khi kết thúc và một ít gỗ hoặc đá. |
| **EX05 — Vườn có người chăm**; sau Q08 và có luống Q07 | Giao người phù hợp chăm luống → cung cấp hạt, nước và công cụ làm vườn → xem người đó gieo/tưới → thu một vụ. Có thể dùng luống sẵn có, không bắt buộc xây thêm. | Hạt giống thường, bữa ăn và hướng dẫn tự động hóa; không bắt buộc chờ ngoại tuyến. |
| **EX06 — Tiếng động dưới vách**; sau Q11 | Tìm cửa hang và đọc biển cảnh báo → quan sát thú từ điểm an toàn → chọn lùi ra hoặc tự vệ → khảo sát mạch sắt ở nhánh nông → về báo Duy. | Mốc hang, thông tin nguy hiểm và ít quặng sắt; không bắt buộc giết thú. |
| **EX07 — Dấu mốc trong hang**; sau EX06 và Q13 | Chuẩn bị đèn → vào nhánh sâu, tránh hoặc đối phó thú → đọc hai mốc đo cũ → sao lại ghi chú và thoát hang. Thất bại có thể quay lại từ cửa hang. | Bản sao ghi chú được bảo vệ, mở hội thoại về lịch sử đo nước và ít khoáng vật tùy chọn. |
| **EX08 — Lãnh địa của thú**; sau EX06 | Duy hướng dẫn nhận biết dấu cảnh báo → chọn quan sát/đi vòng hoặc dùng vũ khí tự vệ trước thú phòng vệ → trở về trại. Nếu săn, có thể thu da dày hoặc móng từ thú đã hạ. | Sơ đồ đường an toàn; nhánh săn có thêm cơ hội nhận nguyên liệu hiếm, nhánh tránh nhận vật liệu thường tương đương về tiện ích. |
| **EX09 — Luống cây bản địa**; sau Q14 và EX05 | An nhận diện cây gần hồ → lấy mẫu/hạt tại điểm đảm bảo, không cần chặt cây hiếm → khai hoang một ô được người chơi chọn → giao việc gieo và thu hoạch. | Hạt bản địa, lời thoại bảo tồn và giống cây thực phẩm; không thay thế mẫu Q24. |
| **EX10 — Nhật ký mực nước**; sau Q20, EX02 và EX07 | So sánh bản sao mốc hang với quan sát hồ → cùng Linh và An kiểm tra hai mốc → lưu ghi chú vào nhật ký → chia sẻ với cộng đồng. Nếu cuộc họp Q29 đã qua, chia sẻ tại trại. | Ghi chép đọc lại và hội thoại bổ sung ở Q29 hoặc tại trại; không thay đổi điều kiện hay ba lựa chọn tháp. |

Nếu người chơi đã vượt cấp mở khóa, nhiệm vụ vẫn có thể bắt đầu sau đó; không
chạy lại thưởng cũ hoặc hoàn thành thay người chơi. Vật phẩm nhiệm vụ được lưu
riêng, khôi phục từ điểm lưu khi cần, không thể bán hoặc mất khi bị hạ gục.

### 5. Người trợ giúp thực sự làm việc

- **Vai trò và đề xuất:** Linh ưu tiên hỗ trợ kỹ thuật; Duy trinh sát, thu
  thập và tuần tra; An chăm cây, hạt giống và dược liệu; Mai chăm sóc và sơ
  cứu. Vai trò là gợi ý phù hợp câu chuyện, không khóa vĩnh viễn lựa chọn việc
  khác mà nhân vật có thể thực hiện.
- **Giao việc:** tại bảng cộng đồng, chọn nhân vật, việc, khu vực an toàn và
  công cụ. Có thể bật chế độ *đề xuất việc theo năng lực*; mặc định người chơi
  xác nhận trước khi nhân vật bắt đầu. Một nhân vật chỉ có một việc hoạt động
  tại một thời điểm; nhiệm vụ hộ tống/cốt truyện tạm ưu tiên và sau đó cho
  phép tiếp tục hoặc đổi việc.
- **Công cụ và đầu vào:** rìu cho chặt cây, cuốc cho khai thác đá, dụng cụ làm
  vườn cùng hạt và nước cho trồng trọt. Chuyển công cụ vào ô giao việc được
  xác nhận và không thể đồng thời dùng, bán hay giao cho người khác. Người
  chơi có thể thu hồi; nếu hết đầu vào, hết chỗ chứa hoặc công cụ không dùng
  được, nhân vật dừng và báo lý do, không xóa tài nguyên.
- **Công việc nhìn thấy được:** người thu thập đi tới điểm tài nguyên hợp lệ, thực hiện
  động tác chặt/khai thác rồi mang sản phẩm về kho; người làm vườn đi tới ô
  đất, khai hoang theo vị trí người chơi xác nhận, gieo, tưới và thu hoạch.
  NPC không tự dựng vườn hay tiêu vật liệu ngoài phạm vi đã giao. Lúa và rau
  là các cây lương thực đề xuất, cần chốt công thức và thời gian sinh trưởng.
- **Giới hạn và an toàn:** sản lượng chậm hơn người chơi tự làm; chỉ tiến triển
  khi người chơi hoạt động, không tạo tài nguyên ngoại tuyến. Tuyến có thú
  nguy hiểm hoặc thời tiết xấu thì NPC cảnh báo và quay về/dừng; NPC không chết
  vĩnh viễn, không tự chiến đấu hoặc khai thác tài nguyên nhiệm vụ. Sản phẩm
  chỉ vào kho sau xác nhận, không nhân đôi khi mất kết nối.
- **Giao diện:** hiển thị công việc, công cụ được giao, điểm đến, tiến độ và
  lý do đang chờ; người chơi đổi việc, thu hồi công cụ hoặc tạm dừng bất cứ
  lúc nào. Đây là mở rộng so với sản xuất theo thời gian bản mẫu hiện có,
  không giả định NPC hiện đã có đường đi và hoạt ảnh làm việc đầy đủ.

### 6. Sức khỏe, thể lực và thú tấn công

- Thanh **Máu** và **Thể lực** đặt gọn ở phía trên cảnh chơi, có số hiện tại /
  tối đa, màu kèm nhãn và cảnh báo rõ ràng; không chỉ dựa vào màu. Giữ giao
  diện gọn khi nhiệm vụ và bảng trạng thái đang mở; hỗ trợ Việt/Anh.
- Ban đầu đề xuất kế thừa mốc **100 máu, 100 thể lực** trong
  [SYSTEMS.md](./SYSTEMS.md). Chạy, né và tấn công tiêu hao thể lực; nghỉ hồi
  thể lực, thức ăn và băng hỗ trợ hồi máu theo luật sinh tồn. Các mức sát
  thương, tốc độ hồi và chi phí cần chơi thử, chưa coi là giá trị cuối.
- Thuộc tính chiến đấu gồm máu tối đa, thể lực tối đa, sát thương công cụ/vũ
  khí và khả năng giảm sát thương của trang bị. Không thêm cấp nhân vật hay
  điểm kỹ năng riêng trong đề xuất MVP này; Cấp Đảo vẫn là cấp khu định cư.
  Giới tính/ngoại hình không thay đổi chỉ số.
- Thú phòng vệ có trạng thái đi tuần → cảnh báo → truy đuổi/tấn công → trở về
  lãnh địa. Có âm thanh/động tác báo trước và vùng phát hiện rõ trong hướng
  dẫn; người chơi có thể né, rút lui hoặc đánh trả. Đề xuất chỉ một số loài
  tấn công, không để thú nguy hiểm xuất hiện trong vùng đáp và trại an toàn.
- Khi máu về 0, áp dụng quy tắc hồi phục và ba lô của [SYSTEMS.md](./SYSTEMS.md):
  không mất cấp, công cụ, đồ nhiệm vụ hay kho; có cách nhận lại ba lô ngay cả
  khi không quay lại được. Thất bại trong hang không làm mất đường tiến truyện.
  Bảo hộ Cấp 1–29 vẫn ngăn **người chơi khác** tấn công/giao dịch; không loại
  bỏ nguy cơ thú NPC đã được báo trước.
- Máy chủ xác thực vị trí, thể lực, đòn đánh, sát thương, chiến lợi phẩm, hoạt
  động NPC và trạng thái nhiệm vụ; máy khách chỉ hiển thị và gửi ý định. Không
  có sát thương hoặc khai thác ngoại tuyến.

### 7. Tiêu chí đánh giá và kiểm chứng sau khi được duyệt

- Đo diện tích đất đi lại được của bản đồ mới và bản cũ bằng cùng phương pháp;
  mục tiêu xấp xỉ 4 lần. Kiểm tra bốn vùng đáp đều có đường đi, nước và vật
  liệu cơ bản; đo thời gian đi tới mục tiêu đầu trò chơi thay vì chỉ tăng kích thước.
- Chơi thử hồ/câu cá, cả hai lối xử lý thú, hang và giao việc thu thập/trồng
  trọt; kiểm tra hết công cụ, hết hạt/nước, kho đầy, đổi việc và mất kết nối.
- Kiểm tra nhiệm vụ cũ, các bản lưu đang ở giữa Q01–Q30, công trình và vị trí
  nhân vật sau thay đổi bản đồ; cần phương án chuyển vị trí an toàn và giữ
  nguyên ID, vật phẩm, phần thưởng và lựa chọn đã lưu. Không tự đánh dấu nhiệm
  vụ cũ hay mới hoàn thành chỉ vì chuyển bản đồ.
- Đo lại nhịp 45–60 phút cho Q01–Q05 và tổng thời gian Q01–Q30. Mục tiêu
  16–20 giờ hiện tại là giả định cần đánh giá lại khi bổ sung vùng và nhiệm vụ,
  không tự coi là đã đạt; nhiệm vụ phụ không được biến thành cày bắt buộc.
- Đo FPS, bộ nhớ, thời gian tải và mật độ sinh vật trên cấu hình mục tiêu;
  tải theo vùng và giới hạn số NPC/động vật hoạt động đồng thời để kiểm chứng
  các ngưỡng hiệu năng hiện có.

## Giả định nền tảng

- Trình duyệt máy tính trước; chưa cam kết hỗ trợ tốt thiết bị di động trong MVP.
- Camera góc nhìn thứ ba; WASD và chuột.
- Ưu tiên mô hình ít đa giác tự tạo hoặc gói tài nguyên có giấy phép rõ ràng cho trò chơi thương mại. Lưu lại nguồn và giấy phép từng tài nguyên.
- Dùng định dạng GLB/glTF nén, bản đồ kết cấu tổng hợp, LOD, kết xuất theo bản thể cho cây/đá lặp lại; giới hạn vật thể và hiệu ứng đồng thời.
- Bộ dựng hình đã chốt là Babylon.js sau bản mẫu đo hiệu năng; trước bản phát hành cần xác nhận lại với cùng GLB tối ưu và thiết bị cấu hình thấp theo các giới hạn trong [TECHNICAL.md](./TECHNICAL.md).
- Ngân sách thử nghiệm ban đầu cho một khu vực đang tải: tối đa khoảng 200.000 tam giác nhìn thấy, 150 lệnh vẽ và 256 MB kết cấu GPU; tải ban đầu khu Cấp 1 nhắm dưới 20 MB sau nén, phần còn lại tải theo khu vực. Đây là ngưỡng để đo hiệu năng, không thay thế phân tích hiệu năng.
- Ngưỡng thiết kế ban đầu: 60 FPS trên cấu hình khuyến nghị, tối thiểu 30 FPS trên cấu hình thấp nhất công bố ở độ phân giải mục tiêu. Mọi ngưỡng phải được đo trên trình duyệt thật.
- Có thể dùng mô hình/tài nguyên miễn phí nhưng không đưa tài sản chưa rõ giấy phép hoặc cần ghi công mà chưa ghi nhận vào bản phát hành.

## Phạm vi tính năng

### Bắt buộc

- Tạo tài khoản, đăng nhập, lưu đám mây và tiếp tục trên cùng tài khoản.
- Chọn giới tính / ngoại hình và một trong bốn vùng tiếp đất; chọn vùng chỉ đổi tài nguyên khởi đầu.
- Di chuyển 3D, camera, tương tác, hành trang và bản đồ.
- Đói, khát, sức khỏe, thể lực, thời tiết và hạ gục có phục hồi.
- Thu thập, chế tạo, nấu ăn, trồng trọt và xây dựng khu định cư.
- Cứu Linh, Duy, An và Mai; hoàn thành tuyến cốt truyện Cấp 1–30.
- Nâng Cấp Đảo, mở công trình và phân công dân làng.
- Kênh thế giới, bạn bè, tin nhắn riêng, chặn / báo cáo / tắt tiếng ngay từ Cấp 1.
- Ở Cấp 1–29: không hiển thị nhân vật đại diện người chơi khác trên đảo; không giao dịch hoặc tấn công lẫn nhau.
- Ở Cấp 30: xưởng đóng tàu, thuyền hàng, tàu tuần tra căn bản, chuyến biển hướng dẫn và chợ giao dịch an toàn giữa người chơi cấp 30 trở lên.
- NPC cướp biển chỉ xuất hiện trong tình huống hàng hải ở Cấp 30; trong MVP có cảnh báo và cơ chế đổi tuyến / quay về, chưa có hải chiến đầy đủ.

### Không làm trong MVP

- PvP, công thành, cướp đảo hoặc chiếm tiền đồn của người chơi.
- Hạm đội nhiều tàu chiến, bang hội, liên minh, xếp hạng cạnh tranh.
- Hỗ trợ đầy đủ màn hình cảm ứng / mobile browser.
- Trò chuyện thoại, giao dịch qua tiền thật hoặc vật phẩm trả phí có ảnh hưởng sức mạnh.
- Ngày đêm cần người chơi đăng nhập đúng giờ, năng lượng giới hạn, hoặc vật liệu nhiệm vụ chỉ có thể mua từ người khác.
- Mô phỏng thủy triều, gió, thời tiết và va chạm tàu ở mức vật lý thực.

## Các lát cắt phát triển

### Lát cắt 0 — Chứng minh điều khiển và hiệu năng

- Một mảng rừng / bãi biển ít đa giác.
- Nhân vật đi bộ, chạy, xoay camera, nhặt và dùng một vật phẩm.
- Đo tải ban đầu, FPS, bộ nhớ và thời gian tải tài nguyên.
- **Hoàn tất khi:** người chơi điều khiển mượt, không xuyên địa hình, cảnh đạt ngưỡng FPS mục tiêu trên cấu hình đã chọn.

### Lát cắt 1 — Trại sống sót (Cấp 1–5)

- Bãi đáp, 3–5 tài nguyên, lửa, nơi trú, nước sạch và một trận bão có báo trước.
- Cứu Linh, sửa radio, nâng trại tới cấp 5.
- Tài khoản, lưu trên đám mây, kênh thế giới, bạn bè và tin nhắn đã hoạt động; người chơi chưa gặp nhân vật đại diện khác.
- **Hoàn tất khi:** người chơi mới hiểu được vòng lặp mà không cần hướng dẫn bên ngoài và có thể hoàn thành cấp 5 trong khoảng 45–60 phút.

### Lát cắt 2 — Nông trại và cộng đồng (Cấp 6–10)

- Trồng trọt, nước lọc, nhà ở, giao việc và cứu Duy.
- Kiểm tra báo cáo / chặn / tắt tiếng, giới hạn trò chuyện và khôi phục danh sách bạn bè.
- **Hoàn tất khi:** nhu cầu dân cư có ích nhưng không biến thành phí bảo trì bắt buộc hoặc khiến người chơi mới bế tắc.

### Lát cắt 3 — Khám phá và chế tạo (Cấp 11–20)

- Vách Đá, Đầm Xanh, trạm quan sát, An và Mai.
- Khai mỏ, bè, cầu, trạm y tế, lò nung, xưởng và tuyến tiếp tế.
- Mở nghiên cứu công thức và bản đồ vùng.
- **Hoàn tất khi:** mọi vật liệu nhiệm vụ có nguồn đảm bảo; người chơi có thể đi đường vòng thay vì phải thu thập lặp.

### Lát cắt 4 — Trung Tâm và Trạm Khí Tượng (Cấp 21–29)

- Tiền đồn, các bộ phận tháp, nhà kính, máy phát và diễn tập bão.
- Nhiệm vụ chính và lựa chọn cốt truyện đều có thể hoàn thành PvE.
- **Hoàn tất khi:** nâng cấp từ 21 đến 29 không yêu cầu PvP, giao dịch với người chơi khác hoặc thời gian đăng nhập theo lịch.

### Lát cắt 5 — Bến cảng và giao dịch (Cấp 30)

- Mở xưởng tàu, hoàn thiện một thuyền hàng và tàu tuần tra căn bản.
- Một chuyến biển ngắn, cảnh báo cướp biển và lựa chọn quay về an toàn.
- Chợ an toàn: tạo đăng bán, mua, hủy và hoàn tiền; chỉ người chơi cấp 30 trở lên sử dụng.
- **Hoàn tất khi:** giao dịch không nhân đôi hoặc làm mất vật phẩm khi hai thao tác xảy ra đồng thời; người chơi hiểu rõ rời vùng tân thủ trước khi xác nhận cấp 30.

## Tiêu chí nghiệm thu chung

- **Tiến trình:** có thể hoàn thành cấp 1–30 trong khoảng 16–20 giờ chơi mục tiêu; không có cổng thời gian thực dài nhiều giờ.
- **Sinh tồn:** đăng xuất không làm đói, khát, mất máu hoặc mất đồ.
- **Bảo hộ:** tài khoản Cấp 1–29 không thể là mục tiêu tấn công hoặc bị giao dịch lừa mất vật phẩm; cấp cao hơn không thể kéo họ vào PvP.
- **Lưu dữ liệu:** hoàn thành nhiệm vụ, chế tạo, xây dựng và giao dịch đều được lưu; sau mất kết nối có thể tiếp tục từ trạng thái cuối cùng đã xác nhận.
- **Giao dịch:** vật phẩm / tiền chỉ chuyển khi máy chủ xác nhận giao dịch; hủy và hết hạn hoàn trả đúng cho chủ cũ.
- **Hiệu năng:** đo FPS, thời gian tải, mức dùng bộ nhớ và lỗi trên các cấu hình trình duyệt mục tiêu; không dùng cảm giác chủ quan làm tiêu chí duy nhất.
- **Khả năng truy cập:** có phụ đề, cỡ chữ đọc được, chỉnh âm lượng và đổi phím các thao tác chính.

## Rủi ro cần giải quyết sớm

1. **Phạm vi trực tuyến:** triển khai máy chủ và lưu trên đám mây ngay từ đầu làm tăng độ phức tạp; cần chốt xác thực, lưu dữ liệu và trách nhiệm khi mất kết nối trước khi làm nhiều nội dung.
2. **Hiệu năng web 3D:** đo trên máy cấu hình thấp từ Lát cắt 0; không chờ tới khi dựng đủ năm vùng.
3. **Cân bằng sinh tồn:** theo dõi thời điểm người chơi phải ăn/uống; nếu bị ngắt nhịp quá thường xuyên, giảm hao hụt trước khi tăng độ khó.
4. **Tính kinh tế:** không để nguyên liệu hiếm hoặc chợ người chơi trở thành con đường duy nhất để nâng cấp cốt truyện.
5. **Nội dung Cấp 1–30:** tạo một vùng nhỏ nhưng hoàn chỉnh trước khi mở rộng bản đồ và thêm nhiều loại công trình.
