# Phía máy chủ

API NestJS cho Đảo Survival. Khi đã cấu hình PostgreSQL, API cung cấp các
điểm cuối tài khoản và phiên, lối chơi Q01–Q05 do máy chủ kiểm soát với xác thực
vị trí, cùng cổng kết nối xã hội Socket.IO. Nếu không có cấu hình cơ sở dữ liệu,
`/api/health` báo `database: not_configured` và `/api/ready` trả về HTTP 503;
các route lối chơi sẽ không được đăng ký.

## Cấu hình PostgreSQL

1. Sao chép `.env.example` thành `.env`.
2. Đặt `DATABASE_URL` trỏ đến cơ sở dữ liệu cục bộ `desert_island_survival`.
   Không ghi nhận `.env` hoặc đưa thông tin xác thực thật vào hệ thống quản lý mã nguồn.
3. Cài đặt phụ thuộc bằng `npm install`.

Cơ sở dữ liệu của dự án được tạo cục bộ thông qua Homebrew PostgreSQL. Áp dụng
thay đổi lược đồ bằng các bản di chuyển TypeORM; tính năng tự động đồng bộ lược đồ
đã bị tắt. Chuyển đổi dữ liệu tạo tài khoản, phiên chứa token đã băm, ảnh chụp trạng thái hòn đảo
thuộc sở hữu tài khoản, kết quả lệnh idempotent và các bảng xã hội
(tình bạn, chặn, tắt tiếng, tin nhắn trò chuyện, báo cáo người chơi, sự kiện
kiểm toán).

Đối với kiểm thử tích hợp, hãy đặt thêm `TEST_DATABASE_URL` trỏ đến một cơ sở
dữ liệu riêng có tên kết thúc bằng `_test` (ví dụ `desert_island_survival_test`).
Bộ kiểm thử từ chối mọi tên khác, áp dụng các bản di chuyển lên cơ sở dữ liệu đó và
chỉ xóa dữ liệu trong cơ sở dữ liệu đó.

## Các lệnh

```bash
npm run start:dev
npm run migration:show
npm run migration:run
npm run build
npm test -- --runInBand
npm run test:e2e -- --runInBand
npm run test:integration
```

Máy chủ phát triển phía giao diện chuyển tiếp `/api` đến `http://localhost:3000`.

## API lối chơi

- `POST /api/auth/register` và `POST /api/auth/login` chấp nhận tên người dùng
  dài 3–24 ký tự và mật khẩu dài 12–128 ký tự. Phiên sử dụng mật khẩu băm
  Argon2id và cookie HttpOnly, SameSite=Lax.
- `POST /api/auth/logout` thu hồi phiên cookie hiện tại; `GET /api/auth/me`
  trả về tài khoản đã xác thực.
- `GET /api/game/state` trả về ảnh chụp trạng thái hòn đảo thuộc sở hữu tài khoản.
- `POST /api/game/command` chấp nhận UUID `requestId`, `expectedVersion` hiện
  tại, một hành động được máy chủ hỗ trợ, các đầu vào riêng của hành động và
  vị trí `x`/`z` của người chơi. Các hành động Q01–Q05 được gắn với các điểm
  trong bố cục thế giới dùng chung (`src/game/world-layout.ts`, được sao chép
  sang máy khách); máy chủ từ chối vị trí nằm ngoài bán kính tương tác hoặc không
  thể đến được bằng tốc độ chạy từ vị trí được chấp nhận gần nhất (HTTP 422).
  Lệnh và cập nhật trạng thái được ghi nhận trong cùng một giao dịch; các lệnh
  trùng lặp sẽ phát lại kết quả đã lưu.
- Các lệnh tài nguyên và vật phẩm: `gather_resource { target: nodeId }` (công
  cụ đang cầm, nhịp độ thu thập, nút cạn/mọc lại), `craft_item { target: recipe }`
  (`rope`, `stone_axe`, `stone_pickaxe`, `plank` tại bàn lập kế hoạch),
  `equip_item { target: itemId }`, `unequip_item { target: slot }`. Dữ liệu dùng
  chung nằm trong `src/game/world-layout.ts` (các nút được tạo) và
  `src/game/items.ts` (vật phẩm, ô, công thức); giới hạn túi 24 ô được áp dụng
  mỗi khi nhận vật phẩm.
- `POST /api/game/heartbeat` (mỗi 10 s khi tab hiển thị) tích lũy thời gian chơi
  chủ động để các nút mọc lại và kích hoạt cảnh báo bão Q05. Khoảng trống trên
  20 s không được tính, vì vậy thời gian ngoại tuyến không bao giờ được tính.
- `API_RATE_LIMIT_PER_MINUTE` (mặc định 120) đặt giới hạn REST toàn cục; bộ
  kiểm thử tích hợp tăng giới hạn này vì hành trình mô phỏng diễn ra nhanh.

## Mã lỗi

Mọi lỗi REST đều có phần thân
`{ statusCode, code, message, params }`, và các ack Socket.IO thất bại có dạng
`{ ok: false, error, code, params }`. `code` là một giá trị ổn định từ
`src/common/error-codes.ts` (ví dụ `INSUFFICIENT_ITEMS`,
`TOOL_REQUIRED`, `OUT_OF_RANGE`, `RATE_LIMITED`); `params` chứa id và
số (`{ items: [{ item, missing }] }`, `{ tool, resource }`,
`{ seconds }`). `message` là văn bản tiếng Anh chỉ dành cho nhà phát triển và
nhật ký. Máy khách dịch `code` + `params`, vì vậy không bao giờ hiển thị `message` cho
người chơi.

Hãy ném lỗi bằng các hàm hàm tạo trong `src/common/api-error.ts`
(`badRequest`, `notFound`, `conflict`, `unprocessable`, …).
`ApiExceptionFilter` ánh xạ mọi `HttpException` khác theo status (xác thực DTO
→ `VALIDATION_FAILED` với `params.details`, 401 → `AUTH_REQUIRED`, 409 →
`STATE_CONFLICT`, 429 → `RATE_LIMITED`, …) và trả về `INTERNAL_ERROR` không
có thông tin chi tiết đối với lỗi bất ngờ.

Để thêm mã: thêm mã đó vào `ERROR_CODES`, sao chép tệp đến
`apps/client/src/shared/game-data/error-codes.ts`, và thêm
`errors.codes.<CODE>` vào mọi tệp ngôn ngữ máy khách. Kiểm thử máy khách sẽ thất bại
nếu bản sao khác hoặc thiếu bản dịch.

## Thời gian thực và tính năng xã hội

Socket.IO được phục vụ tại `/api/socket.io`. Bắt tay phải mang cookie
`island_session`; tài khoản được lấy từ phiên phía máy chủ và socket sẽ bị ngắt
kết nối khi đăng xuất. Các sự kiện (được xác nhận bằng
`{ ok, data | error }`):

- `player:move { x, z }` — xác thực và ghi nhận di chuyển; các lượt di chuyển
  bị từ chối sẽ trả về vị trí có thẩm quyền.
- `chat:world { body }` — 5 tin nhắn / 10 s, tối đa 280 ký tự, không lặp lại
  tin nhắn trong vòng 30 s; các ký tự điều khiển/bidi bị loại bỏ và
  `CHAT_BLOCKED_TERMS` tùy chọn được che đi.
- `chat:direct { toAccountId, body }` — chỉ dành cho bạn bè, từ chối nếu một
  trong hai bên đã chặn bên kia; 8 tin nhắn / 10 s.
- Máy chủ đẩy các sự kiện `chat:world:message`, `chat:direct:message`,
  `chat:hidden`, `presence:update` và `social:update`.

REST tại `/api/social` (yêu cầu cookie phiên): `GET overview`,
`POST friends/requests { username }`, `POST friends/:id/accept`,
`DELETE friends/:id`, `POST|DELETE blocks/:id`, `POST|DELETE mutes/:id`,
`POST reports { accountId, messageId?, reason, details? }`,
`GET chat/world`, `GET chat/direct/:id`. Tin nhắn từ người gửi đã bị tắt
tiếng/chặn được lọc ở phía máy chủ. Tin nhắn bị ba người chơi khác nhau báo cáo
sẽ bị ẩn. Các hành động chặn, báo cáo, che nội dung và tự động ẩn được ghi vào
`audit_events` mà không lưu nội dung tin nhắn.

Tiến trình lưu trạng thái hiện diện, giới hạn tốc độ và vị trí trực tiếp trong
bộ nhớ; cách này phù hợp với một bản sao API. Hãy thêm Socket.IO Redis bộ kết nối
trước khi mở rộng quy mô. Quy tắc Q06–Q10 đã tồn tại phía máy chủ nhưng chưa
được gắn với vị trí trong thế giới.
