# Thiết kế kỹ thuật — Trò chơi web Sinh Tồn Hoang Đảo

## Mục đích và quyết định chính

Tài liệu chọn kiến trúc thực dụng cho trò chơi 3D trên trình duyệt, trực tuyến ngay từ lần đăng nhập đầu và có khả năng mở rộng từ đảo riêng sang bến giao dịch / vùng biển nhiều người. MVP tập trung Cấp Đảo 1–30; hải chiến PvP và chiếm đảo người chơi được thiết kế sẵn về ranh giới hệ thống nhưng chưa triển khai trong MVP.

| Lớp                | Lựa chọn đề xuất                                                              | Lý do                                                                                     |
| ------------------ | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Ngôn ngữ           | TypeScript                                                                    | Dùng chung kiểu dữ liệu ở phía giao diện và máy chủ; hệ sinh thái web trưởng thành       |
| Ứng dụng web       | Vite + React                                                                  | Tải nhanh, phù hợp trò chơi dạng SPA (ứng dụng web một trang); React đảm nhiệm menu, trò chuyện, kho đồ và HUD |
| Công cụ 3D         | Babylon.js — đã chốt cho MVP                                                  | Nhiều hệ thống 3D tích hợp sẵn; chấp nhận dung lượng tải lớn hơn để giảm công sức ghép tính năng |
| Nội dung 3D        | Blender → GLB/glTF, Meshopt và KTX2                                           | Quy trình phổ biến, nén mô hình và vân bề mặt, tải theo khu vực                           |
| API / nghiệp vụ    | NestJS + TypeScript + REST                                                    | Hợp với đội ngũ và các dịch vụ NestJS đang có trong không gian làm việc; đủ cho logic MVP |
| ORM                | TypeORM + PostgreSQL                                                          | Theo lựa chọn của chủ dự án và phù hợp quy ước NestJS hiện tại                            |
| Đăng nhập          | Xác thực do trò chơi quản lý trong NestJS; Argon2id và phiên phía máy chủ     | Không phụ thuộc dịch vụ xác thực ngoài; dùng thư viện chuẩn thay vì tự viết mật mã       |
| Trò chuyện thời gian thực | Socket.IO qua NestJS Cổng kết nối                                             | Kênh thế giới, bạn bè, tin nhắn và bến MVP; đã quen thuộc với bộ công nghệ hiện có       |
| Phòng thời gian thực | Socket.IO trước; đánh giá Colyseus khi có nhu cầu đồng bộ trạng thái trò chơi phức tạp | Tránh thêm máy chủ công nghệ thứ hai trước khi kết quả đo kiểm chứng minh là cần thiết |
| Dữ liệu            | PostgreSQL                                                                    | Giao dịch phù hợp cho kho đồ, cấp đảo, tài khoản và chợ                                   |
| Bộ nhớ đệm         | Redis khi cần mở rộng nhiều bản sao                                            | Bộ chuyển tiếp Socket.IO, trạng thái hiện diện và dữ liệu tạm; không bắt buộc ở một bản sao |
| Triển khai          | Kubernetes sẵn có; GitHub Actions + Argo CD                                   | Actions kiểm tra/dựng/đẩy ảnh container; Argo CD đồng bộ trạng thái từ kho GitOps         |
| Phân phối web/tài nguyên | Web tĩnh trong container trên Kubernetes; lưu trữ đối tượng/CDN tùy hạ tầng hiện có | Dùng được cổng vào/CDN hiện tại, không bắt buộc chuyển dịch vụ lưu trữ                 |
| Kiểm thử           | Vitest, Jest (NestJS), Playwright                                             | Kiểm thử đơn vị, tích hợp và hành trình trình duyệt                                       |

Bộ kết xuất MVP đã chốt là Babylon.js sau khi cân nhắc các tính năng dựng trò chơi tích hợp sẵn. Kết quả đo kiểm không cho thấy khác biệt FPS trong cảnh thử, nhưng Babylon có dung lượng tải ban đầu lớn hơn; cần giữ tài nguyên tải theo khu vực và kiểm tra trên thiết bị cấu hình thấp trước khi đưa vào vận hành thực tế. Đề xuất dùng NestJS cho phần máy chủ không phải vì Go hoặc Rust chạy không tốt, mà vì MVP chưa cần tối ưu CPU ở quy mô lớn, còn TypeScript/NestJS giúp đội ngũ triển khai nhanh và dùng lại mẫu thiết kế sẵn có. Có thể tách dịch vụ Go sau này nếu số liệu vận hành thực tế chỉ ra một điểm nghẽn cụ thể.

## Sơ đồ kiến trúc

```text
Trình duyệt
  ├─ React UI (HUD, inventory, chat, menu)
  ├─ Babylon.js (renderer MVP đã chốt)
  ├─ HTTPS + session cookie ─> NestJS API ──> TypeORM ──> PostgreSQL
  ├─ WebSocket ──────────────> NestJS Socket.IO (chat, bạn bè, bến MVP)
  └─ Sau này: Colyseus nếu cần authoritative game rooms phức tạp

GitHub Actions ──> Container Registry ──> GitOps repo ──> Argo CD ──> Kubernetes
Kubernetes ──> API / chat / static web; Redis khi scale nhiều replica
Asset pipeline ──> Object Storage/CDN ──> GLB, texture, âm thanh
```

### Ranh giới trách nhiệm

- **React:** giao diện và trạng thái tạm như menu đang mở; không giữ quyền quyết định vật phẩm hoặc kết quả.
- **Babylon.js:** kết xuất hình ảnh, camera, hoạt ảnh, nhập liệu, tương tác và hiệu ứng. Chọn vì có nhiều hệ thống 3D tích hợp hơn; các luật sinh tồn, nhiệm vụ, kho đồ và tính năng trực tuyến vẫn thuộc mã trò chơi/phía máy chủ, không do bộ máy trò chơi cung cấp.
- **NestJS API:** kiểm tra hành động quan trọng như chế tạo, nộp vật liệu, nâng cấp, hoàn tất nhiệm vụ, mua/bán và đổi quyền sở hữu.
- **Socket.IO:** chuyển tin nhắn, thông báo bạn bè, kênh thế giới và trạng thái hiện diện ở bến MVP. Có thể đồng bộ nhân vật đại diện trong phòng nhỏ; không gửi lệnh chuyển tài sản qua trò chuyện.
- **Colyseus:** chưa phải phần phụ thuộc của MVP. Chỉ thêm nếu phòng nhiều người cần ghép trận và đồng bộ trạng thái có thẩm quyền phía máy chủ mà phần tự xây trên Socket.IO trở nên khó bảo trì.
- **Mô-đun xác thực:** tạo tài khoản, xác thực mật khẩu và quản lý phiên; không tự xây thuật toán băm hoặc thuật toán token.
- **TypeORM:** ánh xạ thực thể và di chuyển lược đồ PostgreSQL; mọi thay đổi lược đồ đi qua các bản di chuyển có kiểm soát.
- **PostgreSQL:** nguồn dữ liệu chính của tài khoản trò chơi, đảo, nhiệm vụ, kho đồ, công trình, tiền tệ và đơn hàng.
- **Lưu trữ đối tượng/CDN:** phân phối tài nguyên có phiên bản; dữ liệu người chơi không lưu trong tệp của ứng dụng người chơi hoặc gói tài nguyên.

## Mô hình trực tuyến theo cấp

### Cấp 1–29: trực tuyến nhưng đảo riêng

- Người chơi đăng nhập, lưu dữ liệu đám mây, đọc kênh thế giới, kết bạn và nhắn tin.
- Mỗi đảo là dữ liệu riêng của chủ tài khoản; không nạp nhân vật người chơi khác vào cảnh.
- Trò chuyện có thể diễn ra theo thời gian thực qua Socket.IO, nhưng không đồng bộ vị trí, vật phẩm hoặc trạng thái sinh tồn giữa hai người.
- Nhiệm vụ và xây dựng chạy theo hành động của chủ đảo; không phụ thuộc việc bạn bè đang trực tuyến.

### Cấp 30+: bến giao dịch và phòng chung

- Bến cảng công cộng dùng phòng Socket.IO với số người giới hạn trong MVP; nếu cần mô phỏng/trạng thái trò chơi phức tạp hơn, đánh giá Colyseus ở giai đoạn sau.
- Chợ và trao đổi đều được NestJS xác thực; không tin ứng dụng phía người chơi báo rằng giao dịch đã thành công.
- Chuyến biển ban đầu là tuyến của người chơi; không cần mô phỏng hạm đội đông người trong cùng một cảnh để hoàn tất MVP.
- Từ cấp 40, các phòng tranh chấp dùng máy chủ có quyền quyết định đối với vị trí, mục tiêu và kết quả. Đây là giai đoạn sau MVP.

## Xử lý trạng thái trò chơi và lưu dữ liệu

### Dữ liệu chính

| Thực thể          | Ví dụ trường                                                            |
| ----------------- | ----------------------------------------------------------------------- |
| Tài khoản         | `userId`, trạng thái đăng nhập, thời điểm tạo                           |
| Đảo               | `ownerId`, Cấp Đảo, vùng bắt đầu, cấu hình khu định cư, phiên bản trạng thái |
| Nhân vật          | ngoại hình, sức khỏe, đói/khát, vị trí hồi sinh                         |
| Kho đồ            | vật phẩm, số lượng, vị trí trong túi/kho, phiên bản                     |
| Nhiệm vụ          | nhiệm vụ đã mở/hoàn thành, lựa chọn có ảnh hưởng hội thoại              |
| Công trình        | loại công trình, vị trí, cấp nâng cấp                                   |
| Đơn hàng chợ      | người bán, vật phẩm ký quỹ, giá, hạn, trạng thái                        |
| Giao dịch         | hai bên, số tiền/vật phẩm, khóa idempotency, kết quả                    |
| Quan hệ xã hội    | quan hệ bạn bè, chặn, thiết lập trò chuyện                               |

### Quy tắc lưu

- Lưu ở PostgreSQL qua phía máy chủ; phần giao diện chỉ lưu đệm dữ liệu giao diện và thiết lập không nhạy cảm.
- Lưu ngay sau thay đổi quan trọng: nâng cấp, hoàn thành nhiệm vụ, chế tạo, xây dựng và giao dịch.
- Dùng giao dịch cơ sở dữ liệu cho việc vừa trừ tiền vừa chuyển vật phẩm. Mỗi yêu cầu có mã idempotency (đảm bảo xử lý lặp không tạo giao dịch trùng) để thử lại khi lỗi mạng.
- Mỗi đảo có `stateVersion`; thao tác cập nhật kiểm tra phiên bản để tránh hai yêu cầu ghi đè cùng lúc.
- Nhịp cập nhật sinh tồn chỉ chạy khi có phiên chơi hoạt động; khi ngoại tuyến, người chơi không bị đói, khát, mất máu hay tấn công.
- Sao lưu PostgreSQL tự động và thử quy trình khôi phục trước khi mở beta; mức sao lưu/thời hạn lưu cụ thể phụ thuộc nhà cung cấp.
- Tin nhắn chỉ được lưu ở mức tối thiểu cần thiết cho lịch sử và xử lý báo cáo; chính sách thời hạn lưu phải công bố trước phát hành.

## Xác thực tự quản lý cho MVP

MVP có thể dùng hệ thống xác thực do trò chơi tự vận hành, nhưng “tự viết” nghĩa là tự xây luồng đăng ký/đăng nhập và chính sách tài khoản, **không tự viết thuật toán bảo mật**.

- Dùng thư viện Argon2id được duy trì để băm mật khẩu; không lưu mật khẩu ở dạng rõ, không mã hóa mật khẩu theo cách có thể giải mã lại.
- Sau đăng nhập, tạo ID phiên ngẫu nhiên đủ mạnh, lưu trạng thái phiên phía máy chủ trong PostgreSQL và gửi cookie `HttpOnly`, `Secure`, `SameSite`.
- Socket.IO xác thực cùng phiên lúc bắt tay kết nối (bắt tay); không tin `userId` do ứng dụng phía người chơi tự gửi.
- MVP cần đăng ký, đăng nhập, đăng xuất, hết hạn/thu hồi phiên, giới hạn số lần thử đăng nhập và luồng khôi phục tài khoản. Xác minh email nên bật trước beta công khai.
- Các yêu cầu thay đổi dữ liệu dùng biện pháp bảo vệ CSRF/origin phù hợp với cookie phiên. Không lưu access token hay mật khẩu trong `localStorage`.
- Bí mật, khóa phiên và cấu hình email chỉ đưa vào Kubernetes Secret / hệ thống quản lý bí mật hiện có; không ghi nhận vào mã nguồn hoặc kho GitOps.
- Nếu đội ngũ không muốn chịu trách nhiệm vận hành quy trình đặt lại mật khẩu, xác minh email và hỗ trợ tài khoản, hãy chuyển sang nhà cung cấp OIDC đã chọn trước beta; miền/hồ sơ trò chơi vẫn giữ độc lập với nhà cung cấp.

## Quy tắc máy chủ nắm quyền quyết định

Ứng dụng phía người chơi gửi **ý định**, máy chủ tính **kết quả**. Ví dụ:

1. Ứng dụng phía người chơi gửi yêu cầu chế tạo với `recipeId` và số lượng.
2. Máy chủ kiểm tra công thức đã mở, đúng công trình, có đủ nguyên liệu và túi còn chỗ.
3. Máy chủ trừ nguyên liệu, cộng thành phẩm trong một giao dịch.
4. Ứng dụng phía người chơi chỉ cập nhật giao diện sau phản hồi xác nhận.

Áp dụng cùng nguyên tắc cho thu thập, cấp đảo, Hải Tệ, chợ và PvP tương lai. Chuyển động có thể dự đoán ở ứng dụng phía người chơi để điều khiển mượt; máy chủ giới hạn tốc độ và xác thực tương tác / vật phẩm. Không cho phép ứng dụng phía người chơi tự gửi “tôi có 100 quặng” hoặc “tôi đã chiếm đảo”.

Các ngưỡng bảo hộ là luật phía máy chủ:

- `islandLevel < 30`: từ chối mọi mục tiêu đột kích/PvP và sự kiện cướp biển.
- `islandLevel >= 30 && islandLevel < 40`: cho phép chuyến biển PvE; từ chối PvP giữa người chơi.
- `islandLevel >= 40`: chỉ PvP nếu hai bên vào vùng / sự kiện tranh chấp hợp lệ và ghép cặp chấp nhận.
- Giao dịch vật phẩm giữa người chơi chỉ khi cả hai tài khoản đạt Cấp 30 trở lên.

## Trò chuyện, bạn bè và an toàn cộng đồng

- Socket.IO xác thực cookie phiên lúc bắt tay kết nối (bắt tay); mỗi kết nối gắn với ID người dùng đọc từ phiên phía máy chủ, không lấy ID người gửi do ứng dụng phía người chơi tự khai.
- Kênh thế giới phân theo vùng / ngôn ngữ; tin nhắn riêng chỉ gửi tới người nhận đã xác định.
- Có giới hạn tần suất, giới hạn độ dài, tắt tiếng, chặn, báo cáo và công cụ điều hành.
- Trạng thái chặn được áp dụng phía máy chủ: hai bên không nhận tin nhắn riêng của nhau.
- Không để tính năng trò chuyện hay tài khoản Supabase phía ứng dụng người chơi ghi trực tiếp kho đồ, tiền, cấp độ hoặc giao dịch.
- Mất kết nối trò chuyện không làm mất tiến trình chơi; người chơi có thể kết nối lại và tải lại dữ liệu đã xác nhận.

## Quy trình tài nguyên 3D

1. Tạo hoặc chỉnh sửa mô hình trong Blender với tỷ lệ, điểm gốc và tên node thống nhất.
2. Xuất GLB/glTF; kiểm tra giấy phép và lưu đường dẫn nguồn, vai trò mô hình trong [ASSET_CATALOG.md](./ASSET_CATALOG.md).
3. Nén lưới bằng Meshopt; vân bề mặt dùng KTX2/Basis và atlas khi hợp lý.
4. Tạo LOD cho vật thể lớn; dùng kết xuất theo bản thể cho cây, đá và cỏ lặp lại.
5. Tải theo vùng đang khám phá; tài nguyên hiếm / ở xa không nằm trong gói khởi động.
6. Chạy kiểm tra kích thước, lỗi vật liệu, FPS và bộ nhớ trước khi nhập vào nhánh chính.

Các mô hình Kenney CC0 dùng cho bản mẫu nằm trong [assets/models/](../assets/models/); mỗi gói giữ lại tệp `LICENSE.txt`. Danh mục ghi rõ tài nguyên nào là nội dung tạm và chưa xác nhận tối ưu về mặt hình ảnh trong cảnh Babylon.js.

Ngân sách đầu tiên được ghi trong [MVP.md](./MVP.md) là giả thuyết để đo kiểm, không phải giới hạn cứng cho mọi thiết bị. Cả hai bản mẫu dùng WebGL 2 làm đường cơ sở; WebGPU chỉ là tùy chọn tăng tốc nếu bộ kết xuất được chọn hỗ trợ và lối chơi vẫn chạy khi WebGPU tắt.

## Đo kiểm bản mẫu Babylon.js và Three.js

Không chọn bộ máy trò chơi chỉ bằng một cảnh quay hoặc FPS trung bình. Bản mẫu giai đoạn 1 nằm trong [renderer-benchmark/](../renderer-benchmark/), dựng cùng giá trị sinh dữ liệu (hạt giống dữ liệu) và khối lượng thử nghiệm:

- Địa hình tạo theo thủ tục, nước, cây/đá dùng kết xuất theo bản thể, vật phẩm, ánh sáng/bóng và nhân vật hình khối ít đa giác; WASD, camera và nhặt vật phẩm.
- Cùng WebGL2, giá trị sinh dữ liệu, vùng hiển thị kết xuất 1280×720, tỷ lệ điểm ảnh 1 và logic đo kiểm.
- Chạy bằng `cd desert-island-survival/renderer-benchmark && npm install && npm run build && npm run preview`; chọn bộ kết xuất/khối lượng thử nghiệm trong thanh trên cùng.
- Đo thời gian tải bộ máy trò chơi + cảnh, FPS p50/p5, thời gian khung hình p95, số lệnh vẽ WebGL và số tam giác đã gửi đi (bao gồm cả lượt kết xuất bóng). Bộ nhớ GPU không có API chuẩn; heap JS chỉ hiện nếu trình duyệt hỗ trợ.

### Kết quả bản mẫu

Đo trên macOS / Apple M1 Pro, GPU `ANGLE Metal`, trình duyệt nhúng VS Code (Chromium 150 / Electron 43), bản dựng dùng trong môi trường vận hành thực tế, 15 giây mỗi lượt. Khối lượng thử nghiệm chuẩn chạy một lượt mỗi bộ máy; khối lượng nặng chạy ba lượt mỗi bộ máy. Các số kiểm thử tải cao là trung vị của ba lượt.

| Khối lượng thử nghiệm              | Bộ kết xuất |  FPS p50 / p5 | Khung hình p95 | Lệnh vẽ p50 | Tam giác p50/khung hình |
| ---------------------------------- | ---------- | ------------: | --------: | -------------: | -----------------: |
| Chuẩn: 600 cây, 220 đá, 450 bụi    | Babylon.js | 120.5 / 114.9 |    8.7 ms |             47 |            119,200 |
| Chuẩn: 600 cây, 220 đá, 450 bụi    | Three.js   | 120.5 / 116.3 |    8.6 ms |             42 |            112,978 |
| Nặng: 1.500 cây, 520 đá, 1.100 bụi | Babylon.js | 120.5 / 114.9 |    8.7 ms |             47 |            244,800 |
| Nặng: 1.500 cây, 520 đá, 1.100 bụi | Three.js   | 120.5 / 114.9 |    8.7 ms |             47 |            229,078 |

Hai bộ kết xuất đều chạm trần làm mới 120 Hz ở p50 ngay cả với khối lượng nặng. Vì vậy kết quả **không chứng minh bộ máy nào có FPS tối đa cao hơn**; trong cấu hình thử này, hiệu năng kết xuất đủ tương đương để không phải là yếu tố quyết định. Số tam giác khác nhau do hình khối cơ bản của từng bộ máy có cấu trúc hơi khác nhau, dù số đối tượng và giá trị sinh dữ liệu giống nhau.

Trong một lần tải đầu trên cùng hồ sơ trình duyệt, thời gian `tải engine + scene` lần lượt khoảng 773 ms (Babylon) và 62 ms (Three). Bản dựng dùng trong môi trường vận hành thực tế tạo khối mã đầu vào của bộ kết xuất Babylon khoảng 5.40 MB / 1.23 MB gzip, so với Three khoảng 543 KB / 135 KB gzip. Đây là kích thước khối mã đầu vào, không phải tổng dung lượng tải trang; Babylon còn phát sinh các khối mã shader phụ. Kết quả thể hiện chi phí tải ban đầu lớn hơn rõ rệt của cấu hình nhập thư viện hiện tại, không phải kết luận mọi dự án Babylon đều có cùng kích thước.

**Quyết định: dùng Babylon.js cho MVP.** Lựa chọn này ưu tiên camera, nhập liệu, GUI và tích hợp vật lý/công cụ sẵn có để giảm phần phải tự ghép. Đánh đổi là khối mã đầu vào Babylon lớn hơn khoảng 9 lần trong cấu hình đo kiểm hiện tại và tải cảnh chậm hơn; đây là chi phí đã chấp nhận, cần theo dõi bằng ngân sách tải và phân tích hiệu năng trên thiết bị mục tiêu. Three.js vẫn có FPS tương đương trong phép đo và là lựa chọn thay thế nếu dung lượng tải trở thành vấn đề thực tế.

### Giới hạn và bước xác nhận trước khi vận hành thực tế

- Đây mới chỉ là phép đo kiểm tạo theo thủ tục; chưa dùng cùng GLB, hoạt ảnh thật, KTX2/Meshopt, LOD, tải tài nguyên qua mạng, giao diện lối chơi thực tế hoặc thiết bị cấu hình thấp.
- Hình ảnh và số tam giác chưa hoàn toàn tương đương; bộ đếm lệnh vẽ bọc các WebGL API vẽ nên có một ít phần tải phụ chung.
- FPS bị giới hạn bởi màn hình/trình duyệt 120 Hz. Cần đo thêm trên máy mục tiêu 60 Hz/cấu hình thấp và thử khối lượng lớn hơn trước khi đặt ngân sách thiết bị.
- Bước tiếp theo là thay nhân vật hình khối cơ bản bằng cùng một GLB đã tối ưu, căn chỉnh chất lượng bóng/vật liệu, đo khi bộ nhớ đệm còn trống trên trình duyệt dùng thực tế và kiểm tra trên thiết bị cấu hình tối thiểu.

## Kubernetes và CI/CD

Kubernetes hiện có phù hợp để triển khai trò chơi. Kubernetes không tự động giúp trò chơi mở rộng tốt; cần thiết kế API không lưu trạng thái cục bộ, lưu trạng thái bền vững ở PostgreSQL và cấu hình dịch vụ thời gian thực đúng cách.

### Luồng phát hành

1. GitHub Actions chạy kiểm tra quy tắc mã, kiểm tra kiểu, kiểm thử, dựng ứng dụng giao diện/phía máy chủ và kiểm tra ảnh container.
2. Actions dựng ảnh container có thẻ không đổi theo mã ghi nhận SHA, quét và đẩy vào kho container.
3. Actions cập nhật thẻ ảnh container trong kho GitOps (có thể cùng kho nhưng thư mục/nhánh triển khai phải rõ).
4. Argo CD theo dõi kho GitOps, đồng bộ manifest/Helm chart (cấu hình triển khai) vào namespace tương ứng.
5. Kubernetes chạy tác vụ chuyển đổi dữ liệu của phiên bản mới; triển khai cuốn chiếu API sau khi chuyển đổi dữ liệu thành công.
6. Kiểm thử nhanh trên môi trường thử nghiệm; đưa lên môi trường vận hành thực tế theo quy trình phê duyệt/chuyển phiên bản hiện có.

GitHub Actions thực hiện tích hợp liên tục (CI) và cập nhật trạng thái mong muốn; Argo CD là bên đồng bộ triển khai. Không cần để cả Actions lẫn Argo CD cùng quản lý một tài nguyên bằng `kubectl apply`.

### Khối lượng công việc đề xuất

| Khối lượng công việc | MVP                                                 | Ghi chú triển khai                                                                |
| ----------------- | --------------------------------------------------- | --------------------------------------------------------------------------------- |
| Ứng dụng web       | Container Nginx hoặc dịch vụ lưu trữ tĩnh hiện có   | Nếu chạy trong cụm, dùng Ingress/CDN; tài nguyên lớn nên tải từ lưu trữ đối tượng/CDN |
| NestJS API + trò chuyện | Một ảnh container, có thể cùng tiến trình cho MVP | Có phép kiểm tra sẵn sàng/hoạt động; đưa cấu hình và bí mật ra ngoài ảnh            |
| PostgreSQL        | Ưu tiên dịch vụ Postgres hiện có hoặc dịch vụ được quản lý | Nếu chạy trong K8s, cần operator (bộ điều phối), lưu trữ bền vững, sao lưu và khôi phục đã thử |
| Redis             | Chưa bắt buộc ở một bản sao                          | Bổ sung bộ chuyển tiếp/trạng thái hiện diện khi trò chuyện cần chạy nhiều bản sao  |
| Colyseus          | Chưa triển khai trong MVP trừ khi phép đo yêu cầu    | Sau này chạy Deployment riêng và cấu hình tìm kiếm/định tuyến phòng                |

Trước khi mở rộng Socket.IO ra nhiều bản sao, cấu hình bộ chuyển tiếp Redis hoặc một cơ chế pub/sub tương đương để các bản sao gửi được sự kiện tới nhau. WebSocket cần được Ingress hỗ trợ hết thời gian chờ/nâng cấp đúng cách. Không lưu phiên, kho đồ hay trạng thái phòng chỉ trong bộ nhớ của một pod nếu cần khởi động lại hoặc chạy nhiều bản sao.

Di chuyển lược đồ phải tương thích cuốn chiếu: ưu tiên thêm cột/bảng trước, triển khai mã đọc lược đồ mới, rồi mới loại bỏ lược đồ cũ ở bản phát hành sau. Không chạy cùng một bản di chuyển đồng thời từ mọi bản sao.

### Bí mật, dữ liệu và giám sát

- Dùng Kubernetes Secret được cấp từ hệ thống quản lý bí mật hiện có; không để giá trị thật trong Git.
- Tách namespace và thông tin xác thực cơ sở dữ liệu giữa môi trường phát triển/thử nghiệm/vận hành thực tế.
- Có sao lưu PostgreSQL tự động, thời hạn lưu và diễn tập khôi phục.
- Thu thập nhật ký có request ID, số liệu về độ trễ API, lỗi cơ sở dữ liệu, kết nối lại, trò chuyện và giao dịch; không ghi mật khẩu, cookie/ID phiên hoặc nội dung nhạy cảm vào nhật ký.
- Đặt API, cổng thời gian thực và PostgreSQL cùng vùng gần người chơi mục tiêu; xác nhận bằng kiểm tra độ trễ từ Việt Nam trước beta.

## Thứ tự triển khai kỹ thuật

1. **Nền tảng:** Vite/React, bản mẫu Babylon/Three, Docker Compose, NestJS, TypeORM, PostgreSQL và kiểm thử phiên xác thực.
2. **Cấp 1–5:** đảo riêng, trạng thái do máy chủ quyết định, lưu đám mây, trò chuyện thế giới và bạn bè.
3. **Cấp 6–29:** nhiệm vụ, công trình, kho đồ, công thức và bản đồ theo vùng.
4. **Cấp 30:** chợ giao dịch nguyên tử, bến Socket.IO, thuyền hàng và tàu tuần tra căn bản, tải tài nguyên theo tuyến.
5. **Sau MVP:** Redis khi cần mở rộng trò chuyện; đánh giá Colyseus/Go chỉ khi số liệu cho thấy Socket.IO/NestJS không còn phù hợp; sau đó mới làm hải chiến PvP.

MVP có thể bắt đầu bằng một cổng API/trò chuyện NestJS, một PostgreSQL và các bản triển khai phía giao diện/phía máy chủ trên Kubernetes. Dùng TypeORM xuyên suốt phần máy chủ của MVP; không đưa Prisma vào cùng dịch vụ.

## Quyết định công nghệ phía máy chủ: NestJS, Go hay Rust?

| Lựa chọn                | Ưu điểm                                                                                                                  | Chi phí / nhược điểm                                                                           | Đánh giá cho dự án                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **NestJS / TypeScript** | Đội ngũ đã quen NestJS/TypeORM; cùng ngôn ngữ với ứng dụng phía người chơi; mô-đun, kiểm tra dữ liệu và Socket.IO tích hợp tốt; phát triển nhanh | CPU/bộ nhớ thường cao hơn Go; cần để ý vòng lặp sự kiện khi có tác vụ bị giới hạn bởi CPU | **Chọn cho MVP và phần máy chủ chính ban đầu**                                         |
| **Go**                  | Tệp nhị phân/container gọn, xử lý đồng thời tốt, phù hợp cổng kết nối hoặc dịch vụ mô phỏng tải cao                      | Thêm ngôn ngữ và ranh giới hợp đồng/dịch vụ; tạo ma sát khi luật trò chơi còn đổi thường xuyên | Cân nhắc tách dịch vụ cụ thể sau khi đo được điểm nghẽn                              |
| **Rust**                | Hiệu năng cao, kiểm soát bộ nhớ và an toàn kiểu mạnh                                                                     | Đường cong học, tốc độ phát triển và tuyển dụng cao hơn; không đem lợi ích rõ cho API/trò chuyện MVP | Chưa nên dùng cho MVP; chỉ cân nhắc nếu có khối lượng công việc đặc thù và kỹ năng Rust trong đội |

Kubernetes chạy được cả ba; việc cụm đã sẵn sàng không phải lý do để chọn Go hoặc Rust. Với MVP hiện tại, phần khó là luật trò chơi, lưu giao dịch, trò chuyện và nội dung—không phải mô phỏng hàng nghìn thực thể theo thời gian thực. NestJS phù hợp hơn để triển khai nhanh và đồng bộ với TypeORM.

Nguyên tắc tiến hóa: bắt đầu bằng **ứng dụng nguyên khối dạng mô-đun trên NestJS**. Theo dõi CPU, bộ nhớ đống, độ trễ vòng lặp sự kiện, độ trễ p95 và chi phí cơ sở dữ liệu; chỉ tách một dịch vụ Go khi phân tích hiệu năng chỉ rõ mô-đun gây nghẽn và có hợp đồng API/sự kiện ổn định. Không viết lại toàn bộ trò chơi chỉ vì lo ngại tải trong tương lai.
