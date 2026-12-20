# Giao diện người dùng

Tài liệu nghiệp vụ: [thiết kế gameplay](../../biz/GAMEPLAY.md),
[luật trò chơi](../../biz/GAME_LOGIC.md) và [nhiệm vụ Q01–Q30](../../biz/QUESTS_MVP.md).
Danh sách đầy đủ có trong [README dự án](../../README.md).

Máy khách Vite + React + Babylon.js. Cảnh tải nhân vật GLB nam/nữ được chọn, Linh,
các vật thể thiên nhiên/sinh tồn của Kenney (lều, lửa trại, rương,
bàn làm việc, công trình, tài nguyên) từ thư mục `assets/models` của không gian làm việc.
Việc đăng ký/đăng nhập tài khoản, chọn giới tính và nơi cập bến, cùng chuỗi
nhiệm vụ Q01–Q30 diễn ra trong thế giới: các mục tiêu khả dụng hiển thị dấu
`?` và vòng tròn khi ở gần, HUD nhắc `E` khi ở trong phạm vi, và bảng nhiệm vụ hiển thị
vị trí cùng khoảng cách của từng hành động. Túi đồ, tiến độ nhiệm vụ, vị trí và
việc nâng cấp Cấp 30 được lưu lại và xác thực bởi API NestJS/PostgreSQL. Q12–Q30
là các nguyên mẫu nhiệm vụ: phương tiện, lặn và thời tiết chưa được mô phỏng
đầy đủ. Nhà kính hỗ trợ cây trồng theo thời gian chơi chủ động; lưới điện và
tháp có công tắc cùng hướng dẫn ngắt an toàn có tính xác định, chứ không mô
phỏng vật lý điện. Có thể xây dựng công trình cảng và mô hình thuyền.
Hành trình có hướng dẫn có thể được điều khiển trong cảnh hòn đảo hoặc một
chế độ xem bản đồ 3D riêng, với các bước được máy chủ xác nhận, kiểm tra nguy
hiểm, lưu tiến độ và quay về cảng an toàn trước khi đến đích. Lên thuyền và
cập bến là các chuyển đổi trạng thái, không phải di chuyển vật lý hay mô phỏng
vật lý thuyền. Sau chuyến đi, chợ cảng hỗ trợ ký quỹ, mua hàng, hủy, hết hạn,
hoàn tiền và NPC bán vật liệu; cả hai tài khoản giao dịch cần đạt Cấp 30
và hoàn thành chuyến đi. Một bến tàu 3D dùng chung mang tính minh họa hiển thị những
người chơi đủ điều kiện khi chợ đang mở. Q30 vẫn hoạt động trong khi các hệ
thống thế giới còn lại chưa hoàn thiện. Trạm dừng có 24 ô chứa đồ;
lò nung có thể luyện sắt và kim loại tinh luyện nhiều lần.

`src/shared/game-data/world-layout.ts`, `chapter-quests.ts`, `items.ts`, `voyage.ts`, và `error-codes.ts` phải
giữ nguyên bản sao chính xác của `apps/server/src/game/world-layout.ts`,
`apps/server/src/game/chapter-quests.ts`, `apps/server/src/game/items.ts`,
`apps/server/src/game/voyage.ts`, và
`apps/server/src/common/error-codes.ts`, theo thứ tự tương ứng;
`npm test` sẽ thất bại nếu chúng khác nhau.

Bảng "Cộng đồng" cung cấp trò chuyện thế giới, bạn bè (lời mời, trạng thái hiện
diện), tin nhắn trực tiếp chỉ dành cho bạn bè, tắt tiếng, chặn và báo cáo qua
Socket.IO.

```bash
npm install
npm run dev
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

Các kiểm thử Playwright mặc định dùng API giả để kiểm tra nút tên đối tượng,
bàn phím trong hành trang, bước mở túi Q01 và phiên bản trạng thái khi thu thập
đồng thời với heartbeat. Có thể đặt
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` nếu
muốn dùng trình duyệt Chromium đã cài thay vì bản do Playwright tải.
Để chạy hành trình tài khoản mới với NestJS và PostgreSQL thật, chạy `npm run test:browser`
trong `apps/server`: lệnh tạo cơ sở dữ liệu test ngẫu nhiên, chạy di chuyển
lược đồ và xóa đúng cơ sở dữ liệu vừa tạo khi kết thúc. Cần cài phụ thuộc ở
cả hai ứng dụng, Chromium và quyền tạo/xóa cơ sở dữ liệu test.
Một phiên bản của kiểm thử đã xác nhận Q01–Q18 và Q19 từ tài khoản mới. Kiểm thử
hiện có thêm các bước Q19–Q25, nhưng chưa xác nhận thành công toàn bộ hành trình
mở rộng; chưa kiểm thử toàn bộ các nhiệm vụ tiếp theo bằng trình duyệt.
Để chạy riêng các nhiệm vụ sau Q10 từ bản lưu được cấp sẵn vật liệu, dùng
`ISLAND_BROWSER_SPEC=quest-chapter-live npm run test:browser` trong `apps/server`.
Kiểm thử này không thay thế hành trình liên tục từ tài khoản mới.

Các máy chủ phát triển và xem trước chuyển tiếp `/api` (bao gồm WebSocket
Socket.IO tại `/api/socket.io`) đến `http://localhost:3000` theo mặc định;
có thể đặt `ISLAND_API_PROXY_TARGET` cho máy chủ kiểm thử tách biệt. Hãy khởi động
phía máy chủ riêng và áp dụng các bản di chuyển lược đồ TypeORM trước khi đăng ký.

Hòn đảo sử dụng trường độ cao chỉ có ở máy khách (`src/features/world/terrain.ts`)
và vẽ các nút tài nguyên dùng chung bằng các mẫu dựng sẵn tạo instance. Mười ba
cây quanh đầm được dời ra bờ nhưng giữ ID và trạng thái tài nguyên cũ. Cây bị đốn
để lại gốc cây và các nút đã cạn biến mất cho đến khi mọc lại trong thời gian
chơi chủ động.

Điều khiển: WASD để di chuyển, Shift để chạy, E để tương tác với mục tiêu gần
nhất hoặc thu thập cây/đá/bụi cây gần nhất trong phạm vi (thanh tiến trình ngắn
sẽ chạy và hiển thị thời gian còn lại; di chuyển sẽ hủy thao tác). Bảng thao tác
có tab Nhân vật và Giao NPC, hiển thị số công cụ còn trong túi, đang cầm và
NPC đang giữ khi công việc tương ứng được mở. Sau khi mở việc, có thể chế thêm
công cụ phù hợp bằng nguyên liệu; nhận sản phẩm hoặc dừng việc để nhận lại
công cụ khi túi còn chỗ. Cây chín có tín hiệu sáng chuyển động ở các vườn và
nhà kính. Nếu nguồn tài nguyên được hướng dẫn cũng
ở trong phạm vi, E ưu tiên nguồn đó; Q để đổi công cụ đang cầm, F để tự động
di chuyển đến mục tiêu hướng dẫn, G để hiện/ẩn đường dẫn hướng dẫn, M để mở bản
đồ khu vực từ Q09, Tab hoặc I để mở ba lô. Ba lô có tab Nhân vật (trang bị,
24 ô túi và hướng dẫn hồi máu) và Chế tạo; dùng phím mũi tên để chuyển tab,
Tab để chuyển tiêu điểm và Escape hoặc I để đóng. Chế tạo có thanh tiến trình
1–10 giây; dùng nút Hủy hoặc Escape để hủy, di chuyển cũng hủy trước khi gửi
lệnh. Thời gian này chỉ ở máy khách; máy chủ kiểm tra và xác nhận vật phẩm.
B mở bảng các công trình
khả dụng theo tiến độ nhiệm vụ, có nguyên liệu và vị trí xây. J để
mở rộng trình theo dõi nhiệm vụ, N để bật/tắt tên đối tượng trong phạm vi
10 m (tối đa bốn nhãn tránh che nhau). Tên được neo theo vị trí vật thể và
cập nhật theo từng khung hình; tên đã
hiện được ưu tiên nhẹ khi các đối tượng gần nhau, và chỉ ẩn ngoài 10,5 m để
giảm nhấp nháy ở ngưỡng 10 m. H để ẩn gợi ý phím, kéo để xoay camera và dùng
con lăn chuột để phóng to/thu nhỏ.

Bè Q14 được giới hạn trên mặt đầm và có thể rời bè ở bến. Đầm chưa nối biển;
việc ngăn nhân vật đi bộ qua nước vẫn chưa được triển khai.

Di chuyển và chỉ đường (`src/features/world/navigation.ts`,
`src/features/navigation/`): cây, đá, quặng sắt và các công trình trong trại là
các vùng va chạm hình tròn; khi đi vào, nhân vật trượt dọc theo mép thay vì dừng
lại. Bộ chỉ đường chọn mục tiêu khả dụng tiếp theo (hoặc mục tiêu bạn nhấp trong
bảng hành động), nếu không thì chọn nguồn gần nhất của vật liệu còn thiếu, rồi
vẽ đường chấm cùng mũi tên dọc theo tuyến đường A\* tránh chướng ngại vật. Di
chuyển tự động đi theo tuyến đường với tốc độ chạy và dừng trong bán kính tương
tác; mọi thao tác WASD đều hủy. Cây nằm giữa camera và người chơi sẽ bị ẩn để
không che khuất tầm nhìn. Nhấn F3
(hoặc mở bằng `?perf=1`) để xem lớp phủ hiệu năng: FPS, frame-time p95, lệnh vẽ,
tam giác/lưới đang hoạt động, heap JS, thời gian tải lạnh và thời gian thiết
lập cảnh. Có thể xem các số liệu tương tự qua `window.__islandPerf()` để lập
hồ sơ hiệu năng bằng tập lệnh.

## Bố cục mã nguồn

Mã được nhóm theo tính năng. Mỗi tính năng sở hữu các thành phần, logic và CSS
của mình; mã được nhiều tính năng sử dụng nằm trong `shared/`.

```text
src/
  app/            Vỏ ứng dụng: main.tsx, App.tsx (kết nối session, scene, input),
                  TopBar, HudDock, ControlHints, CSS toàn cục
  features/
    auth/         Màn hình đăng ký / đăng nhập
    character/    Thiết lập giới tính và khu vực cập bến
    quests/       Dữ liệu và hành động nhiệm vụ, QuestTracker, ActionPanel, bố trí
    gathering/    Gợi ý tài nguyên, kênh thu thập, lời nhắc "nhấn E"
    navigation/   Chọn mục tiêu hướng dẫn và chip chỉ đường
                  Bản đồ khu vực và điểm đánh dấu người dùng được lưu
    inventory/    Ba lô: trang bị, ô túi, chế tạo
    market/       Chợ cảng, thử lại an toàn, danh sách, hợp đồng NPC
    world/        Scene Babylon, địa hình, va chạm và định tuyến A*,
                  ánh xạ snapshot → scene
    social/       Trò chuyện, bạn bè, DM, tắt tiếng/chặn/báo cáo
    perf/         Lớp phủ hiệu năng F3
  shared/
    api/          HTTP client, tiện ích Socket.IO, useRealtimeSocket
    errors/       Mã lỗi máy chủ → thông báo đã dịch
    game-data/    Tệp sao chép từ máy chủ (bố cục, vật phẩm, mã lỗi)
    hooks/        React hook dùng chung
    ui/           Kiểu dáng biểu mẫu dùng chung
  i18n/           Cấu hình i18next, tệp JSON ngôn ngữ, tiện ích game-text
```

Các tính năng có thể nhập từ `shared/` và `i18n/`; `shared/` không được
nhập từ các tính năng, ngoại trừ `shared/errors` sử dụng nhãn nhiệm vụ để
gọi tên điều kiện tiên quyết còn thiếu.

## Ngôn ngữ (i18n)

Văn bản Giao diện nằm trong `src/i18n/locales/<code>.json` (hiện có `vi.json` và
`en.json`) và được tải bằng i18next. Trong lần truy cập đầu tiên, ngôn ngữ của
trình duyệt được sử dụng và nếu không có thì mặc định là tiếng Việt; bộ chọn ở
thanh trên cùng chuyển ngôn ngữ trực tiếp và lưu lựa chọn trong `localStorage`
(`island.language`).

Để thêm ngôn ngữ:

1. Sao chép `src/i18n/locales/vi.json` thành `src/i18n/locales/<code>.json` và
   dịch mọi giá trị. Giữ nguyên các khóa và `{{placeholders}}`.
2. Đăng ký ngôn ngữ đó trong `LANGUAGES` tại `src/i18n/index.ts`.
3. Chạy `npm test`. Lệnh sẽ thất bại nếu thiếu khóa, thừa khóa, có khóa trống
   hoặc dùng mẫu tạm khác với `vi.json`.

Tên vật phẩm, tài nguyên, địa điểm và nhiệm vụ được dịch theo id
(`src/i18n/game-text.ts`). Các tệp trò chơi-data dùng chung không được dịch vì máy
chủ cũng sử dụng chúng.

Lỗi máy chủ chứa `code` và `params` ổn định (xem README của máy chủ).
`src/shared/errors/translate-error.ts` chuyển chúng thành văn bản từ
`errors.codes.<CODE>` trong tệp ngôn ngữ, thay các id trong `params` (vật phẩm,
công cụ, địa điểm, nhiệm vụ) bằng tên đã dịch. Kiểm thử sẽ thất bại nếu bất kỳ
mã nào trong `error-codes.ts` chưa có bản dịch.
