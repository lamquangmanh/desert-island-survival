# Triển khai dev

## Kiến trúc

Giữ client và server trong repo game hiện có, build hai image riêng theo cùng
commit. Hai phía có dữ liệu game liên quan và thường thay đổi cùng nhau; chưa
cần hai repo, quyền truy cập và vòng phát hành độc lập. Tách repo chỉ khi các
nhóm, quyền hoặc vòng đời thực sự độc lập.

Theo các repo demo: GitHub Actions → Docker Hub → cập nhật Kustomize trong
`gitops-config` → Argo CD → MicroK8s/Traefik. Workflow CD chạy thủ công,
khi push hoặc tạo pull request vào `dev`. ApplicationSet GitOps có mục `island`
cho môi trường `dev`; khi thay đổi được áp dụng, Argo tự đồng bộ. HTTP và Socket.IO
`/api/socket.io` đi cùng HTTPS origin với client. Server chỉ chạy một replica:
trạng thái/socket và các bộ định thời chưa được chứng minh hoạt động đa replica.
Không bật HPA hoặc rollout có hai server đồng thời.

## Chuẩn bị trước lần đầu

1. Commit/push thay đổi của **cả hai repo** theo quy trình của bạn. Trong repo
   `gitops-config`, các manifest nằm tại
   `microk8s/microservice/apps/island/base` và `overlays/dev`; ApplicationSet
   tạo Application `island-dev`. Không áp dụng thêm `application-dev.yaml`
   riêng khi ApplicationSet đang quản lý cùng Application.
2. Trỏ DNS `game.manhlam.name.vn` tới Traefik. Hostname trong `ingress.yaml`
   và `CLIENT_ORIGIN` trong `configmap.yaml` phải luôn khớp nhau.
   Cấp certificate hợp lệ cho domain và tạo TLS Secret `island-tls` trong namespace `dev`
   theo cơ chế quản lý secret của cluster.
3. Chuẩn bị PostgreSQL bền vững riêng cho game, backup và kiểm tra restore.
   Tạo Secret `island-database` trong namespace `dev`, khóa `DATABASE_URL`,
   bằng cơ chế secret an toàn của cluster; không commit URL hoặc mật khẩu.
   Namespace và hai secret phải tồn tại **trước** sync đầu tiên. Database phải
   reachable từ pod; migration cần quyền tạo/sửa schema. Không dùng dữ liệu
   thật để thử restore hoặc migration. Game không sử dụng Redis, gRPC hay JWT:
   phiên đăng nhập được lưu trong PostgreSQL. Không đưa mật khẩu vào ConfigMap.
   Có thể dùng `postgres-external` của namespace `dev` nếu dịch vụ đó đã được
   quản lý bởi ứng dụng khác; tạo database và tài khoản riêng cho game.
4. Tạo hai Docker Hub repository `quangmanhlam/island-client-dev` và
   `quangmanhlam/island-server-dev`, hoặc sửa cả workflow và Kustomize nếu dùng
   tên khác. Cấu hình quyền pull nếu image private. Cấu hình GitHub environment
   `dev` cùng secrets `DOCKER_USERNAME`, `DOCKER_TOKEN` và `GIT_PAT` (quyền
   tối thiểu ghi repo GitOps). Bảo vệ environment bằng approval nếu cần.
   Không in hoặc đưa các secret vào lệnh shell/lịch sử.
5. Đảm bảo domain, secret, database và image đã sẵn sàng **trước** khi đưa mục
   `island` của ApplicationSet lên nhánh được Argo theo dõi, vì auto-sync đang
   bật. Chạy workflow **CD** từ commit game muốn phát hành. Workflow chạy checks, build và
   push hai image, sau đó cập nhật cả hai tag trong một commit GitOps. Nếu push
   GitOps thất bại do xung đột, kiểm tra trạng thái và chạy lại. Các tag mặc
   định `replace-with-commit-sha` không phải image để triển khai.
6. Sau khi xác nhận tag, secret, domain và backup, kiểm tra Application
   `island-dev` do ApplicationSet tạo. Application bật auto-sync, prune và
   self-heal. Không áp dụng trực tiếp overlay bằng `kubectl apply -k`: migration
   là Argo PreSync hook.

PreSync chạy migration TypeORM từ **image server mới** trước khi áp dụng
Deployment. Migration lỗi sẽ chặn sync; xem log Job `island-migration`.
Server cũ có thể vẫn chạy trong lúc migration: chỉ dùng migration tương thích
ngược hoặc lên lịch bảo trì và dừng ghi trước. Liveness không kiểm tra schema;
readiness chỉ kiểm tra kết nối database, không chứng minh migration thành công.
Rollback image không tự rollback schema: xác minh tương thích, backup và lập
quy trình phục hồi/migration riêng trước khi quay lui.

Tags dùng SHA commit giống các repo hiện có nhưng registry vẫn có thể ghi đè:
cấu hình bảo vệ tag bất biến hoặc chuyển sang digest trước production. Workflow
không tự xác nhận triển khai thành công và không chạy smoke test live.

## Kiểm tra sau sync

- Xác nhận Argo sync/health, migration thành công, cả hai pod ready và
  `https://<host>/api/ready` trả 200. Kiểm tra image/tag của cả hai Deployment.
- Mở game qua HTTPS, tạo tài khoản thử, đăng nhập, tải asset, thực hiện một
  thao tác lưu và tải lại trang; kiểm tra kết nối Socket.IO, reconnect và một
  thao tác realtime với hai phiên thử. Xem log và thử restore backup ở DB riêng.
- Không coi đây là production-ready: lượt chơi Q01–Q30, hiệu năng thiết bị
  thấp, asset/license, quan sát vận hành và phục hồi vẫn cần nghiệm thu.

## Compose cục bộ

`docker compose config` kiểm tra cấu hình; để chạy cần Docker daemon. Sau khi
build và khởi động PostgreSQL, chạy migration một lần trước server:

```sh
docker compose build
docker compose up -d postgres
docker compose run --rm --no-deps server node node_modules/typeorm/cli.js -d dist/database/data-source.js migration:run
docker compose up -d
```

Compose chỉ dành cho thử nghiệm: mật khẩu mẫu không an toàn, volume cần backup,
và server production đặt cookie `Secure` nên đăng nhập yêu cầu HTTPS. Để phát
triển HTTP cục bộ, dùng hướng dẫn client/server trong README thay vì coi Compose
là môi trường production.
