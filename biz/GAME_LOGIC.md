# Luật vận hành lối chơi — MVP Cấp Đảo 1–30

Tài liệu này chuyển ý tưởng trong [SYSTEMS.md](./SYSTEMS.md), [MVP.md](./MVP.md) và [MULTIPLAYER.md](./MULTIPLAYER.md) thành luật chơi có thể triển khai. Đây là nguồn chuẩn cho logic MVP khi các tài liệu tổng quan chỉ mô tả ở mức ý tưởng. Cân bằng số lượng vẫn cần chơi thử; không được thay đổi các điều kiện bảo hộ hoặc tính toàn vẹn dữ liệu ở phía máy khách.

## 1. Phạm vi và thuật ngữ

- MVP kết thúc khi người chơi đạt Cấp Đảo 30, kích hoạt Trạm Khí Tượng và mở bến giao dịch.
- Người chơi bắt đầu ở Cấp Đảo 1; Cấp Đảo là tiến trình khu định cư, không phải cấp nhân vật.
- Nhiệm vụ Q01 là hướng dẫn tại Cấp 1. Q02–Q30 lần lượt hoàn tất dự án để đưa đảo lên cấp tương ứng; Q30 đưa người chơi từ Cấp 29 lên 30.
- Người chơi sở hữu một đảo riêng. Trò chuyện và danh sách bạn bè là dịch vụ trực tuyến chung; đảo, túi đồ, công trình và nhiệm vụ thuộc về một người chơi.
- Một hành động là **đã hoàn tất** chỉ sau khi máy chủ xác nhận và lưu thành công. Giao diện không tự cộng vật phẩm, tiền, cấp hoặc tiến độ nhiệm vụ.
- Mọi thời gian sinh tồn, chế tạo và hồi điểm tài nguyên chỉ chạy trong phiên chơi đang hoạt động. Đăng xuất hoặc mất kết nối không tạo thiệt hại ngoại tuyến.

## 2. Trạng thái người chơi và phiên chơi

### Trạng thái phiên

`LOADING → ACTIVE ↔ PAUSED → CLOSED`; khi sức khỏe về 0, chuyển `ACTIVE → DOWNED → ACTIVE`.

- `ACTIVE`: đảo đã tải, nhân vật ở trong trò chơi và tín hiệu duy trì hợp lệ.
- `PAUSED`: tab mất kết nối hoặc ứng dụng ở nền quá 60 giây; dừng các bước mô phỏng sinh tồn và sản xuất của dân làng.
- `CLOSED`: đăng xuất hoặc phiên hết hạn; dừng mọi mô phỏng.
- `DOWNED`: nhân vật không thể di chuyển/thu thập; có bộ đếm hồi phục 60 giây.

Máy khách gửi tín hiệu duy trì định kỳ 30 giây. Máy chủ chỉ tính thời gian hoạt động tới tín hiệu duy trì cuối cùng hợp lệ; không bù thời gian mất kết nối khi kết nối lại. Khi kết nối lại, máy chủ trả về ảnh chụp trạng thái mới nhất đã lưu và trạng thái tác vụ còn hiệu lực.

### Tạo nhân vật và chọn vùng

- Mỗi tài khoản có một nhân vật/đảo trong MVP. Tên hiển thị phải qua kiểm tra độ dài, ký tự và từ cấm.
- Giới tính, ngoại hình và vùng tiếp đất chỉ được xác nhận một lần trước khi khởi tạo đảo; hỗ trợ đổi ngoại hình không ảnh hưởng trạng thái lối chơi.
- Vùng tiếp đất chỉ thay đổi gói vật liệu khởi đầu và vị trí trại. Tất cả vùng có thể tiếp cận nước, thức ăn, gỗ và đá cơ bản mà không cần giao dịch.
- Gói tiếp đất chung gồm 1 nước sạch, 1 suất ăn, 6 cành, 4 đá và 6 dây; gói vùng thêm vật liệu đặc trưng. Mỗi vùng có gỗ/lá cơ bản trong tầm nhìn để dựng nơi trú; vật liệu cứu hộ không thể bán/giao dịch.
- Người chơi không thể vào đảo của người khác trước Cấp 30; sau Cấp 30 chỉ gặp nhau ở bến/sảnh công cộng.

## 3. Vòng lặp và nguyên tắc xử lý hành động

1. Người chơi chọn mục tiêu; giao diện hiển thị vật liệu, công trình và nguy cơ cần thiết.
2. Máy khách gửi ý định có `requestId` duy nhất cùng mã hành động và mục tiêu.
3. Máy chủ xác thực phiên, quyền sở hữu đảo, khoảng cách, trạng thái nhân vật, cấp mở khóa, tồn kho và điều kiện thế giới.
4. Máy chủ xử lý thay đổi liên quan trong một giao dịch; cập nhật phiên bản trạng thái và ghi sự kiện hoàn tất.
5. Máy chủ trả trạng thái mới. Nếu máy khách gửi lại cùng `requestId`, máy chủ trả kết quả cũ thay vì thực hiện lần hai.

Mọi tương tác có khoảng cách kiểm tra phía máy chủ (giá trị bản mẫu: 4 mét cho vật thể/công trình; 6 mét cho NPC). Không chấp nhận vật thể, vị trí hoặc số lượng do máy khách tự khai nếu chúng không khớp trạng thái máy chủ.

### Lệnh, lỗi và sự kiện domain

Mọi lệnh thay đổi trạng thái trên đảo dùng khung dữ liệu `{ requestId, islandVersion, payload }`; lệnh xã hội/tài khoản dùng `{ requestId, payload }`. Máy chủ trả `{ requestId, status, islandVersion?, result }`; `status` chỉ là `COMMITTED` khi giao dịch đã lưu. Máy khách hiển thị thông báo thành công sau trạng thái đó.

Các lỗi nghiệp vụ tối thiểu: `AUTH_REQUIRED`, `NOT_OWNER`, `LEVEL_LOCKED`, `QUEST_NOT_ACTIVE`, `INVALID_TARGET`, `OUT_OF_RANGE`, `INSUFFICIENT_ITEMS`, `INVENTORY_FULL`, `STATE_CONFLICT`, `ALREADY_COMPLETED`, `RATE_LIMITED`. Lỗi phải có mã ổn định và thông điệp có thể dịch; không trả response giả thành công.

Các lệnh MVP: `gather`, `craft`, `consume`, `place_building`, `repair_building`, `assign_villager`, `quest_interact`, `quest_choose`, `submit_level_project`, `confirm_level_up`, `create_listing`, `buy_listing`, `cancel_listing`, `open_direct_trade`, `update_trade_offer`, `confirm_direct_trade`, `cancel_direct_trade`, `send_friend_request`, `accept_friend_request`, `remove_friend`, `send_chat`, `mute_user`, `block_user`, `report_message`. Mỗi lệnh có quyền/điều kiện kiểm tra tương ứng trong tài liệu này.

Các sự kiện máy chủ có thể làm tiến triển nhiệm vụ: `RESOURCE_COLLECTED`, `ITEM_CRAFTED`, `ITEM_CONSUMED`, `BUILDING_PLACED`, `BUILDING_REPAIRED`, `NPC_RESCUED`, `AREA_DISCOVERED`, `DIALOGUE_CHOICE_RECORDED`, `PROJECT_SUBMITTED`, `ISLAND_LEVEL_CHANGED`, `VOYAGE_COMPLETED`. Sự kiện chứa đối tượng thực hiện (`actor`), mục tiêu (`target`), số lượng, thời gian máy chủ và `requestId`; máy khách không thể tự phát sự kiện hoàn tất.

## 4. Chỉ số sinh tồn và thời gian

| Thông số | Luật MVP |
|---|---|
| Nhịp mô phỏng | Máy chủ xử lý mỗi 10 giây; phần thời gian dư bị giới hạn để tránh tăng tốc sau khi bị trễ |
| Ngày trò chơi | 24 phút hoạt động; thời gian ngày đêm chỉ dùng cho ánh sáng, không khóa nhiệm vụ |
| Trạng thái lúc đáp | HP 100, đói 70, khát 70, thể lực 100 |
| Đói | Giảm 12 điểm/ngày trò chơi (0,5 điểm/phút hoạt động) |
| Khát | Giảm 18 điểm/ngày trò chơi (0,75 điểm/phút); vùng nóng tăng tối đa 25% |
| Đói dưới 25 | Hồi thể lực còn 75% tốc độ |
| Khát dưới 25 | Chạy tiêu hao thể lực tăng 25% |
| Đói/khát bằng 0 | Đói gây 1 HP/60 giây; khát gây 1 HP/30 giây; hai hiệu ứng cộng dồn |
| Thể lực | 0–100; chạy bản mẫu tiêu 12 điểm/giây, né tiêu 20 điểm/lần, hồi 18 điểm/giây khi không chạy (giảm theo đói nếu áp dụng) |
| Hạ gục | HP về 0 tạo trạng thái DOWNED 60 giây; hồi tại trại an toàn, không có permadeath |
| Nhu cầu khi ngoại tuyến | Không giảm đói/khát/HP; công trình sản xuất và cây trồng tạm dừng |

Ăn/uống chỉ áp dụng sau khi máy chủ chấp nhận vật phẩm hợp lệ. Không dùng vật phẩm khi đang DOWNED. Khi hồi sinh, HP về 50; đói/khát giữ nguyên, người chơi được bảo vệ khỏi sát thương môi trường trong 10 giây để rời vùng nguy hiểm.

**Mất đồ khi hạ gục:** balô đánh dấu vị trí trong 15 phút hoạt động. Chỉ vật liệu thường đang ở balô có thể mất tối đa 10%; vật phẩm nhiệm vụ, công cụ, đồ khóa và kho nhà không rơi. Hết thời gian, balô được chuyển về hòm thất lạc tại trại với phần còn lại. Không có đồng đội người chơi trên đảo trong MVP; không yêu cầu bạn bè trực tuyến để hồi sinh.

Thời tiết cực đoan luôn có dấu hiệu báo trước ít nhất 2 phút hoạt động. Bão đầu tiên là sự kiện hướng dẫn có kịch bản ở Q05. Thiệt hại chỉ làm công trình cần sửa, không xóa kho hoặc chặn nhiệm vụ. Tác động lạnh/ướt không gây sát thương trong Lát cắt 0; chỉ bật sau khi đã có trang bị và cảnh báo phù hợp.

## 5. Thu thập, tài nguyên và chế tạo

### Điểm tài nguyên

- Máy chủ lưu loại điểm tài nguyên, vùng, lượng còn lại, thời điểm hồi và trạng thái nhiệm vụ liên quan.
- Mỗi lượt thu thập cho 2–6 đơn vị; lượt cuối có thể cho ít hơn để không vượt lượng điểm tài nguyên còn.
- Điểm tài nguyên phổ biến hồi trong 15–30 phút hoạt động; điểm tài nguyên hiếm trong 30–60 phút. Hồi điểm tài nguyên không chạy khi đảo không hoạt động.
- Vật liệu bắt buộc cho nhiệm vụ chính có điểm tài nguyên được đảm bảo hoặc thùng nhiệm vụ riêng; RNG không được là điều kiện tiến trình.
- Mỗi vùng ngoài có nguồn thay thế cho gỗ, đá, nước và thức ăn. Điểm tiếp đất chỉ quyết định đường đi và lượng vật liệu khởi đầu.
- Tool phù hợp giảm thời gian thu thập hoặc tăng sản lượng; không làm tài nguyên hiếm trở thành độc quyền của một vùng.

### Chế tạo

- Công thức mở khi đạt cấp/hoàn tất nhiệm vụ liên quan; giao diện luôn cho xem đầu vào, đầu ra, trạm cần dùng và số lượng.
- Máy chủ kiểm tra công thức, nguyên liệu, không gian túi và quyền dùng trạm; trừ đầu vào/cộng đầu ra trong cùng giao dịch.
- Chế tạo cơ bản hoàn tất tức thời. Chế tạo nâng cao có hàng chờ 15–90 giây hoạt động; hàng chờ tạm dừng khi ngoại tuyến.
- Không có độ bền cho mọi món. Chỉ công cụ/trang bị có độ bền; khi về 0 thì không thể sử dụng cho tới khi sửa.
- Công thức nguyên bản dùng trong bản mẫu nằm ở [SYSTEMS.md](./SYSTEMS.md). Bất kỳ thay đổi giá trị phải được cập nhật đồng thời ở dữ liệu công thức, nhiệm vụ và bài kiểm thử kinh tế.

### Nấu ăn và trồng trọt

- Đun nước: 1 nước thô + 1 cành cây hoặc 1 than tại bếp tạo 1 nước sạch. Bộ lọc nước cũng dùng 1 nước thô + 1 than.
- Nấu món ăn tiêu thụ đúng nguyên liệu khi xác nhận; thành phẩm có hồi phục cố định trong SYSTEMS, không có tỉ lệ ngẫu nhiên.
- Trồng cây tiêu thụ 1 hạt và 1 nước sạch. Cây có 3 giai đoạn, mỗi giai đoạn cần 10 phút hoạt động; vụ mùa chờ khi đảo ngoại tuyến. Không tưới đúng hạn không làm chết cây, chỉ dừng tăng trưởng.
- Thu hoạch một luống cho 3 đơn vị sản phẩm thường; luống/hạt nhiệm vụ có kết quả cố định theo nhiệm vụ.
- Mưa có thể tưới cây tự động trong sự kiện, nhưng không phải nguồn duy nhất để hoàn thành vụ mùa.

### Tồn kho và kho

- Túi có 24 ô cùng giới hạn tải trọng; số xếp chồng, trọng lượng và vật phẩm khóa khai báo trong catalog vật phẩm.
- Giá trị xếp chồng bản mẫu: nguyên liệu thường 99/ô; thức ăn/nước 20/ô; công cụ/trang bị 1/ô; vật phẩm gắn với nhiệm vụ tối đa 10/ô trừ khi là bộ phận duy nhất.
- Vật phẩm nhiệm vụ có cờ `questBound`, không thể bán, giao dịch hoặc mất khi bị hạ gục.
- Kho nhà không có giới hạn thời gian; sức chứa ban đầu do công trình kho xác định. Không xóa vật phẩm khi đầy: hành động nhận thêm phải bị từ chối hoặc gửi vào hòm thất lạc.
- Thay đổi túi/kho phải tăng `stateVersion` của đảo; máy khách cũ nhận lỗi xung đột và tải lại, không ghi đè trạng thái mới.

## 6. Xây dựng và phát triển đảo

### Đặt công trình

1. Chọn bản thiết kế đã mở và vị trí hợp lệ trong vùng xây dựng.
2. Máy chủ kiểm tra chủ đảo, cấp mở khóa, vật liệu, nền đất, khoảng cách tới trại và va chạm.
3. Hiện bản xem trước; chưa trừ vật liệu.
4. Khi xác nhận, máy chủ khóa tài nguyên, tạo dự án xây dựng và trừ vật liệu nguyên tử.
5. Công trình được dựng ngay trong MVP; các cấu trúc cốt truyện riêng có thể cần tương tác sửa chữa theo bước.

Nếu bước 4 lỗi, toàn bộ thao tác rollback. Không có mất vật liệu do hủy ở màn hình xem trước. Sau khi xác nhận dự án thường, hủy trả 100% trước khi xây và 90% sau khi xây bắt đầu; công trình cốt truyện không thể phá bỏ trước khi hoàn thành nhiệm vụ.

### Nâng Cấp Đảo

- Đảo bắt đầu ở Cấp 1. Q01 là hướng dẫn, không tiêu hao vật liệu để tăng cấp.
- Q02–Q30 là các dự án có cấp đích tương ứng. Chỉ mở Q(N+1) sau khi QN hoàn tất và trạng thái đã lưu.
- Để nâng từ N−1 lên N: hoàn tất mục tiêu cốt truyện QN, đáp ứng bản thiết kế/hậu cần được nêu trong QN và xác nhận tại Bảng Kế Hoạch.
- Bảng Kế Hoạch tạm có sẵn tại trại từ đầu; Trạm Chỉ Huy Cấp 5 nâng cấp bảng này nhưng không phải điều kiện vòng lặp để xác nhận Cấp 5.
- Khi QN bắt đầu, bản thiết kế chỉ cần cho mục tiêu bắt buộc của QN được mở tạm cho đúng nhiệm vụ. Nó có thể đặt tại điểm nhiệm vụ nhưng không dùng ngoài mục tiêu; sau khi hoàn tất dự án, bản thiết kế trở thành mở khóa thường theo cấp trong [SYSTEMS.md](./SYSTEMS.md). Cách này cho phép xây nội dung cấp N trong lúc đảo vẫn ở N−1 mà không mở sớm công thức cho toàn bộ trò chơi.
- Cấp 5, 10, 15, 20, 25 và 30 cần thêm đúng chi phí dự án lớn ở bảng “Dự án mở rộng lớn” của [SYSTEMS.md](./SYSTEMS.md). Các vật liệu này được giữ trong ký quỹ khi xác nhận và chỉ tiêu thụ khi dự án hoàn tất.
- Mỗi dự án lớn có gói tiếp tế cốt truyện một lần, cung cấp 70% từng nguyên liệu yêu cầu (làm tròn lên) vào ký quỹ dự án. 30% còn lại có nguồn/điểm tài nguyên đảm bảo trên tuyến nhiệm vụ bắt buộc; không cần giao dịch hoặc PvP.
- Các cấp xen kẽ không có chi phí ẩn: chi phí duy nhất là vật liệu mà QN yêu cầu rõ. Giao diện phải hiển thị số thiếu và nguồn có thể lấy.
- Nâng cấp là giao dịch có tính lũy đẳng; hai lần bấm hoặc kết nối lại không cộng hai cấp. Hủy dự án lớn trước khi xác nhận hoàn tất hoàn lại 100% vật liệu.
- Cấp 30 có màn hình xác nhận riêng, nêu rõ bảo hộ tân thủ kết thúc và chuyến biển có thể gặp cướp biển NPC. Đảo chính không bị NPC đột kích; PvP vẫn đóng.

## 7. Dân làng và công việc

- Dân làng có tên/câu chuyện, không phải tài nguyên tiêu hao. Giải cứu nhân vật cốt truyện thêm họ vào cộng đồng đúng một lần.
- Mỗi người chỉ nhận một vai trò tại một thời điểm. Người chơi có thể chuyển vai trò ở Trạm Chỉ Huy; thay đổi áp dụng sau 10 giây, không làm mất vật liệu đang ở kho.
- Vai trò không khóa nhiệm vụ chính: nếu không phân công đúng người, người chơi tự làm được công việc đó.
- Công việc tạo một đợt sản phẩm vào kho mỗi 10 phút hoạt động, tối đa 3 đợt chờ cho mỗi công trình; mỗi đợt cho 2–4 vật liệu phổ biến theo vùng. Không tạo vật liệu nhiệm vụ độc nhất.
- Sản xuất dừng nếu không có công trình/đầu vào, kho đầy, đảo ngoại tuyến hoặc không có dân làng được phân công. Không có phí lương/đói bắt buộc trong MVP.
- Tuần tra giảm 25% nguy cơ sự kiện thú hoang trên tuyến đã mở nhưng không loại bỏ sự kiện cốt truyện. Lính gác không cho phép tấn công người chơi khác.

## 8. Nguy cơ môi trường và động vật

- Khu vực được mở khóa có cảnh báo nguy cơ trên bản đồ trước khi người chơi đi sâu; khu nhiệm vụ chính không dùng sát thương bất ngờ để chặn tiến trình.
- Động vật hoang dã tránh khu trại có lửa/hàng rào. Sự kiện Q10 dùng thú tìm thức ăn: người chơi cất thức ăn hoặc đặt thiết bị gây tiếng động để xua chúng; không bắt buộc giết động vật.
- Đòn tấn công của động vật có tín hiệu tối thiểu 2 giây; một lần trúng bản mẫu gây 15 HP và đẩy lùi. Động vật rút lui sau một đòn, không truy đuổi vào vùng trại an toàn.
- Không có NPC cướp biển trên đảo trước Cấp 30. Cướp biển NPC chỉ xuất hiện trong chuyến biển được cảnh báo từ Cấp 30; không đột kích đảo quê nhà.
- Không có permadeath, bệnh lây nhiễm hoặc trạng thái không thể chữa trong MVP. Thuốc/băng vải hồi theo giá trị cố định.

## 9. Tiến trình nhiệm vụ

Mỗi nhiệm vụ chính có `questId`, điều kiện mở, danh sách mục tiêu, cờ hội thoại, phần thưởng và hành động hoàn tất.

| Trạng thái | Chuyển tiếp |
|---|---|
| `LOCKED` | Thiếu prerequisite hoặc cấp |
| `AVAILABLE` | Điều kiện đủ; có thể theo dõi |
| `ACTIVE` | Người chơi bắt đầu/nhận nhiệm vụ |
| `OBJECTIVES_COMPLETE` | Mọi mục tiêu bắt buộc đã được máy chủ xác nhận |
| `READY_TO_TURN_IN` | Người chơi tương tác NPC/bảng nhiệm vụ nếu có |
| `COMPLETED` | Phần thưởng và mở khóa được ghi atomically |

- Nhiệm vụ chính tự mở theo tuyến; không thể xóa bỏ hoặc khóa vĩnh viễn. Nhiệm vụ phụ có thể bỏ và nhận lại.
- Mục tiêu chỉ tiến triển từ sự kiện phía máy chủ hợp lệ (nhặt, chế tạo, vào vùng, tương tác, cứu NPC, nộp vật liệu).
- Vật phẩm bị mất/hết hạn có nguồn thay thế trong vùng an toàn hoặc được cấp lại khi đặt lại điểm lưu.
- Mất kết nối giữ nguyên mục tiêu đã xác nhận; mục tiêu chưa xác nhận không được tính.
- Lựa chọn cốt truyện ghi thành cờ; lựa chọn chỉ đổi hội thoại, cảnh và phần thưởng phụ, không chặn Cấp 30.
- Mọi phần thưởng có khóa duy nhất `(userId, questId, rewardId)` để không thể nhận nhiều lần.

Danh sách mục tiêu/điều kiện cho Q01–Q30 nằm trong [QUESTS_MVP.md](./QUESTS_MVP.md).

## 10. Bảo hộ, xã hội và giao dịch

### Bảo hộ

- Cấp 1–29: không có nhân vật đại diện người chơi trên đảo, không có đột kích, giao dịch vật phẩm, PvP hoặc cướp biển NPC nhắm vào đảo/hành trình của người chơi.
- Cấp 30–39: có thể gặp sự kiện cướp biển NPC trong chuyến biển, không có PvP người chơi.
- Cấp 40+ và PvP là nội dung sau MVP. Không triển khai endpoint PvP trong MVP; máy chủ vẫn phải từ chối action PvP theo cấp.
- Quy tắc cấp áp dụng ở máy chủ cho cả khởi tạo lệnh, xác nhận và hoàn tất; không dựa vào giao diện hoặc giá trị gửi từ máy khách.
- Bến công cộng là phòng riêng an toàn, tối đa 32 người; phòng đầy thì cấp một phòng khác. Đảo quê nhà không bao giờ tự trở thành phòng công cộng.

### Trò chuyện

- Kênh thế giới, bạn bè, DM, chặn, tắt tiếng và báo cáo có từ đầu.
- ID người gửi lấy từ phiên; giới hạn tần suất, độ dài tối đa, lọc dữ liệu và kiểm tra chặn thực hiện phía máy chủ.
- Trò chuyện không có API gửi vật phẩm/tiền. Báo cáo lưu mã tin nhắn và thời điểm; quyền truy cập nội dung tuân theo chính sách lưu trò chuyện.
- Giới hạn bản mẫu: tối đa 500 ký tự mỗi tin; thế giới tối đa 1 tin/2 giây, DM tối đa 1 tin/giây, đợt gửi dồn tối đa 5 tin. Máy chủ trả `RATE_LIMITED` kèm thời gian chờ; giao diện không gửi lại tự động liên tục.
- Chặn có hiệu lực hai chiều đối với DM và lời mời kết bạn; người bị chặn không nhận thông báo về thao tác chặn. Tắt tiếng chỉ ẩn nội dung với người thao tác tắt tiếng.
- Lời mời kết bạn cần người nhận chấp thuận; giới hạn 100 bạn bè mỗi tài khoản trong MVP. Chặn xóa quan hệ bạn bè và hủy lời mời đang chờ giữa hai bên.

### Chợ ở Cấp 30

1. Người bán tạo tin đăng bán; máy chủ kiểm tra cấp 30+, vật phẩm có thể giao dịch, số lượng và giá.
2. Tạo tin đăng bán sẽ chuyển hàng vào ký quỹ; không thể dùng hoặc đăng lại cùng vật phẩm.
3. Người mua xác nhận; máy chủ kiểm tra tin đăng bán còn mở, số dư, giới hạn và cấp của cả hai bên.
4. Trong giao dịch, trừ tiền, chuyển hàng, thu phí 2% và đóng tin đăng bán.
5. Hủy/hết hạn trả hàng; thao tác lặp trả kết quả trước đó.

Không cho giao dịch vật phẩm nhiệm vụ, vật phẩm khóa, tiền tệ trả phí hoặc chuyển hàng xuống tài khoản dưới Cấp 30. Vật phẩm không biến mất nếu người mua đầy túi; máy chủ phải gửi vào kho nhận hoặc từ chối trước xác nhận.

Giới hạn MVP: tối đa 20 tin đăng bán đang mở cho mỗi người bán; một tin đăng bán sống tối đa 7 ngày; giá và số lượng phải lớn hơn 0 và nằm trong giới hạn máy chủ cấu hình. Hủy tin đăng bán không thu phí; phí 2% chỉ tính khi mua thành công, làm tròn xuống theo [SYSTEMS.md](./SYSTEMS.md).

### Trao đổi trực tiếp ở bến

- Hai người chơi phải ở bến an toàn, cùng phòng, có Cấp Đảo từ 30 và không chặn nhau.
- Một bên gửi lời mời; bên kia chấp thuận thì tạo phiên trao đổi. Mỗi bên đưa tối đa 10 chồng hàng hóa và Hải Tệ vào khung đề nghị.
- Khi một bên sửa đề nghị, xác nhận của cả hai bị xóa. Sau khi hai bên xác nhận cùng một phiên bản đề nghị, máy chủ kiểm tra túi/kho, quyền sở hữu, giá trị và cấp một lần cuối.
- Máy chủ giữ tài sản trong ký quỹ và chuyển cả hai chiều trong một giao dịch. Nếu một bên hủy, rời phòng, mất kết nối quá 60 giây hoặc không hoàn tất trong 2 phút, ký quỹ được trả nguyên trạng.
- Không có nút “gửi quà” ngoài quy trình này; không thể chuyển tài sản cho người chơi dưới Cấp 30.

## 11. Chuyến biển MVP

- Chuyến biển ở Cấp 30 là tuyến ngắn dạng sự kiện/đồ họa 3D đơn giản, không phải mô phỏng hạm đội real-time.
- Trước khi xuất bến, kiểm tra thuyền, tải trọng, thủy thủ tối thiểu và hàng hóa. Giao diện hiển thị tuyến, thời gian dự kiến, nguy cơ và lựa chọn quay về.
- Mỗi chuyến cần 2 dân làng được phân công làm thủy thủ cho con tàu đang hoạt động; Q30 chỉ cần phân công cho thuyền hàng, tàu tuần tra ở lại bến. Chuyến biển hướng dẫn tiêu thụ 2 suất ăn. Người chơi điều khiển tàu, dân làng không thể bị mất vĩnh viễn.
- Sự kiện cướp biển NPC của MVP chỉ có lựa chọn né tuyến, bỏ một phần hàng đã xác nhận rủi ro hoặc quay về. Không có PvP và không làm mất hàng trong kho chính.
- Người chơi có thể đổi tuyến trong cửa sổ cảnh báo; nếu thuyền bị vô hiệu hóa, hàng rủi ro có thể mất theo phần trăm được hiển thị trước khi khởi hành, tàu được kéo về bến.
- Không chạy chuyến biển khi ngoại tuyến. Mất kết nối trong chuyến biển tạm dừng sự kiện; khi trở lại máy chủ tiếp tục từ trạng thái đã xác nhận.

## 12. Lưu trữ, lỗi và phục hồi

- PostgreSQL là nguồn dữ liệu chuẩn. Máy khách bộ nhớ đệm chỉ dùng để hiển thị và không được dùng làm bằng chứng quyền sở hữu.
- Tự lưu sau hoàn tất mục tiêu, chế tạo, đặt/nâng công trình, thay đổi cấp và giao dịch. Di chuyển thường chỉ lưu vị trí/điểm lưu mỗi 30 giây.
- Giao dịch đa thực thể dùng khóa chống lặp; trạng thái đảo có phiên bản để kiểm soát xung đột lạc quan. Lỗi xung đột yêu cầu tải lại, không âm thầm ghi đè.
- Có điểm lưu định kỳ và sao lưu cơ sở dữ liệu; kiểm thử khôi phục trước beta. Nếu thao tác không xác định do hết thời gian chờ, máy khách hỏi trạng thái theo `requestId`, không tự thử lại với ID mới.
- Không ghi nhật ký mật khẩu, mã cookie/phiên, mã đặt lại hoặc nội dung trò chuyện riêng tư.

## 13. Tiêu chí nghiệm thu logic

- Cùng một request chế tạo/giao dịch gửi lại nhiều lần chỉ có một tác động.
- Không thể chế tạo, nâng cấp, chuyển vật phẩm hoặc nhận phần thưởng bằng cách sửa máy khách.
- Mất kết nối sau khi máy chủ ghi nhận vẫn trả đúng kết quả khi kết nối lại.
- Hai thao tác đồng thời trên cùng kho/tin đăng bán không tạo vật phẩm hoặc tiền âm/nhân đôi.
- Cấp 1–29 không thể bị chọn làm mục tiêu dù máy khách gửi lệnh giả.
- Mọi vật liệu nhiệm vụ chính có nguồn chắc chắn; bỏ qua nhiệm vụ phụ hoặc chọn vùng khác vẫn hoàn thành Q30.
- Đăng xuất qua đêm không làm giảm chỉ số, mất vật phẩm hay tiếp tục sản xuất.
- Hạ gục không yêu cầu bạn bè trực tuyến và không thể mất vật phẩm nhiệm vụ.
- Nhánh lựa chọn Q14/Q24/Q29 không khóa nhiệm vụ tiếp theo.

## 14. Giá trị cần cân bằng bằng chơi thử

Các con số ở trên là mốc triển khai đầu tiên. Cần đo và chỉnh: mức hao hụt chỉ số; đợt sản xuất của dân làng; dung lượng túi/kho; thời gian đi đường; lượng rơi và hồi điểm tài nguyên; độ dài Q01–Q05; nguy cơ chuyến biển; ngưỡng thiết bị FPS/tải. Không thay đổi bằng cấu hình ẩn giữa phiên; cập nhật tài liệu và nhật ký thay đổi lối chơi cùng lúc.
