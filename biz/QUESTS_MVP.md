# Kịch bản nhiệm vụ triển khai — MVP Cấp Đảo 1–30

Đây là bản triển khai chi tiết của tuyến nhiệm vụ trong [QUESTS.md](./QUESTS.md). Phạm vi là Q01–Q30; Cấp 31–50 hiện là hướng nội dung sau MVP, chưa phải cam kết triển khai. Luật trạng thái nhiệm vụ, lưu mục tiêu, chống nhận thưởng lặp và bảo hộ nằm ở [GAME_LOGIC.md](./GAME_LOGIC.md).

## Quy ước triển khai

- Người chơi bắt đầu ở Cấp Đảo 1. Q01 là hướng dẫn ở Cấp 1; Q02–Q30 lần lượt mở cấp đích được ghi trong tên mục.
- Mã nhiệm vụ là `Q01`–`Q30`; mục tiêu dùng ID ổn định dạng `Q01-01`, `Q01-02`... và cờ nhánh có tên riêng như `an_rescue_priority` hoặc `tower_policy`. Không tái sử dụng ID đã lưu dù có sửa câu chữ.
- Mỗi mục tiêu hoàn thành chỉ tính từ sự kiện phía máy chủ. Người chơi được tự do làm việc khác nhưng nhiệm vụ chính không bị hủy.
- Vật liệu ghi “nộp” bị chuyển vào dự án; vật liệu ghi “mang” chỉ cần có trong túi/kho. Không trừ vật liệu khi chỉ xem bản thiết kế.
- Tất cả mục tiêu có thử lại. Nếu một vật thể/NPC không còn tương tác được, máy chủ khôi phục từ điểm lưu hoặc hiện nguồn thay thế; không yêu cầu đặt lại tài khoản.
- Thưởng nhiệm vụ không bao gồm vật phẩm ngẫu nhiên bắt buộc. Vật phẩm nhiệm vụ không thể bán hoặc mất khi bị hạ gục.
- Mốc dự án Cấp 5/10/15/20/25/30 tiêu thụ thêm chi phí chính thức ở bảng “Dự án mở rộng lớn” của [SYSTEMS.md](./SYSTEMS.md). Q card không lặp lại số lượng đó để tránh lệch giữa hai tài liệu.
- Mỗi dự án lớn nhận gói tiếp tế một lần bằng 70% từng loại vật liệu yêu cầu (làm tròn lên); 30% còn lại có nguồn/điểm tài nguyên chắc chắn trên tuyến chính. Gói chỉ dùng cho dự án, không thể bán.

## Bản đồ và nhịp chơi Cấp 1–5

Đảo khởi đầu rộng khoảng 180 × 130 m, có đồi và các vùng tài nguyên riêng: **rừng phía Bắc** dày (gỗ, cành khô, bụi sợi, sỏi), **mỏ đá trên đồi phía Đông Bắc** và **rừng sâu phía Tây Bắc** (tảng đá, mạch quặng sắt), **bãi sợi phía Tây Nam**, rừng nhỏ Đông Nam và bờ biển (cây dừa, gỗ trôi dạt). Vị trí điểm tài nguyên được sinh cố định bằng giá trị sinh dữ liệu chung giữa máy khách và máy chủ (`world-layout.ts`).

- Thu thập bằng `E` tại điểm tài nguyên trong tầm; mỗi lượt mất 1–2,5 giây và cho 2–3 đơn vị. Điểm tài nguyên cạn sau 1–3 lượt và hồi lại sau 15–45 phút **chơi đang hoạt động**.
- Cây rừng cần **Rìu đá** trên tay; tảng đá và quặng sắt cần **Cuốc đá**. Lá dừa, sợi, cành khô, sỏi và gỗ trôi dạt nhặt bằng tay. `Q` đổi công cụ đang cầm.
- Dây bện từ 3 sợi (chế tạo tay); ván xẻ từ 2 gỗ tại Bàn kế hoạch (mở ở Cấp 4).
- Mục tiêu nhịp: 45–60 phút cho Q01–Q05. Lộ trình tối ưu mô phỏng (chạy thẳng, không do dự) cần khoảng 65 lượt thu thập và 10 phút; chương trình tự động trình duyệt biết trước vị trí điểm tài nguyên cần khoảng 12 phút. Người chơi thật cần khám phá, đọc gợi ý và đi vòng qua rừng nên chậm hơn đáng kể; cần chơi thử để xác nhận.

## Q01 — Trước khi trời tối

**Mở:** tạo nhân vật, chọn vùng tiếp đất. **Đích:** hoàn tất hướng dẫn ở Cấp 1.

1. **Kiểm tra túi cứu hộ** (`Q01-01`): nhận 6 cành, 4 đá, 6 dây, 1 suất ăn, 1 nước sạch.
2. **Chọn nền trại** (`Q01-02`) trong bán kính khu khởi đầu.
3. **Chế tạo Rìu đá** (`Q01-06`): 2 cành, 2 đá, 2 sợi thực vật (thu ở bụi cây). Rìu được cầm lên tay ngay.
4. **Dựng mái trú** (`Q01-03`): 12 gỗ (chặt cây trong rừng), 10 lá dừa (cây dừa ven biển), 6 dây. Máy chủ yêu cầu đã có rìu.
5. **Nhóm bếp lửa** (`Q01-04`): 6 cành, 4 đá. Nếu đã dùng vật liệu túi cứu hộ cho rìu, nhặt thêm cành khô và sỏi.
6. **Nghỉ tại trại** (`Q01-05`).

**Thưởng/mở:** công thức cơ bản, Q02. **Nếu thất bại:** không mất vật liệu trước khi xác nhận; tài nguyên cơ bản hồi trong vùng.

## Q02 — Nước không vị mặn (mở Cấp 2)

**Mở:** Q01 hoàn tất.

1. Đánh dấu suối nước ngọt ở bìa rừng.
2. Thu 1 nước thô (có thể lấy lại bất cứ lúc nào sau đó).
3. Đun nước ở bếp bằng 1 cành và uống một lần.
4. Đặt dấu mốc “Nguồn nước” trên bản đồ tại Bàn kế hoạch.
5. Xác nhận dự án Cấp 2.

**Thưởng/mở:** công thức Cuốc đá (Cấp 2), Q03.

## Q03 — Tín hiệu trong gió (mở Cấp 3)

**Mở:** Q02; ba tín hiệu cứu hộ ở mũi Bắc, Đông và Tây của đảo (cách nhau 80–170 m).

1. Dò ba điểm tín hiệu.
2. Thu cuộn dây dù và mảnh kim loại tại điểm rơi dù phía Đông Bắc.
3. **Mở lối tới Linh** (`Q03-06`): cầm Rìu đá, chặt cây đổ chắn lối 3 lần.
4. Sơ cứu và đưa Linh về trại; nói chuyện tại trại, chọn “ưu tiên dựng nơi an toàn”.
5. Xác nhận dự án Cấp 3.

**Thưởng/mở:** Linh gia nhập, Q04. Linh chờ tại điểm rơi và không thể chết.

## Q04 — Đừng bật tháp (mở Cấp 4)

**Mở:** Q03; Linh ở trại.

1. **Chế tạo Cuốc đá** (`Q04-05`): 3 cành, 3 đá, 2 dây.
2. Thu 3 linh kiện phế liệu quanh Điểm cao vô tuyến ở rừng sâu phía Tây (điểm tài nguyên nhiệm vụ đảm bảo).
3. Vào mỏ đá trên đồi hoặc rừng sâu, cầm cuốc khai thác **2 quặng sắt**.
4. Chế tạo bộ thu cứu hộ tại Bàn kế hoạch: 3 phế liệu, 2 dây, 2 quặng sắt.
5. Hiệu chỉnh ba tín hiệu từ Điểm cao vô tuyến; ghi lời cảnh báo “chưa phát công suất cao” và xác nhận dự án Cấp 4.

**Thưởng/mở:** công thức Xẻ ván, Q05. Lựa chọn không thể vô tình bật tháp.

## Q05 — Một đêm qua bão (mở Cấp 5)

**Mở:** Q04.

1. Nhận gói tiếp tế dự án (70% chi phí dự án lớn Cấp 5 vào ký quỹ) và nộp phần còn lại: 12 gỗ, 6 đá, 3 dây, 1 quặng sắt.
2. Dựng kho cơ bản (10 gỗ, 4 dây); cất 1 suất ăn và 1 nước sạch vào kho.
3. Nói chuyện với Linh để nhận cảnh báo bão; có ít nhất 2 phút hoạt động chuẩn bị.
4. Gia cố ít nhất hai trong ba công trình (nơi trú, kho, bếp); mỗi lần gia cố tốn 4 gỗ và 1 dây.
5. Trú bão tại nơi trú; sửa công trình bị ảnh hưởng theo bản vẽ miễn phí của nhiệm vụ.
6. Xác nhận dự án Cấp 5, sau đó xẻ 20 ván (40 gỗ) và dựng Trạm Chỉ Huy: 20 ván, 10 đá, 6 dây.

**Thưởng/mở:** kho, chỗ ở cộng đồng, bảng phân công việc; Q06. Bão không phá hủy vật phẩm kho hoặc công trình cốt truyện.

## Q06 — Qua bờ bên kia (mở Cấp 6)

**Mở:** Q05.

1. Theo dòng suối đến điểm vượt; đánh dấu hai bờ.
2. Dùng 2 sợi chế tạo 2 dây cho dây vịn.
3. Dựng dây vịn tại điểm đánh dấu: 8 gỗ, 4 đá, 2 dây.
4. Lấy mẫu nước ở bờ bên kia và đun thành nước sạch.
5. Nộp dự án Cấp 6.

**Thưởng/mở:** tuyến suối an toàn và Q07. Mẫu nước có thể lấy lại nếu đã dùng trước khi đun.

## Q07 — Hạt giống còn lại (mở Cấp 7)

**Mở:** Q06.

1. Khảo sát vườn bỏ hoang ở vùng Nam hoặc điểm thay thế đã đánh dấu.
2. Thu 3 hạt giống nhiệm vụ; điểm tài nguyên nhiệm vụ luôn có đủ.
3. Dùng sổ tay hiện trường để xác định loại cây ăn được; không cần An đã được cứu.
4. Dựng một luống (8 gỗ, 2 dây), gieo 3 hạt và tưới một lần.
5. Đặt thức ăn vào kho để hoàn tất “bảo quản hạt”.
6. Nộp dự án Cấp 7.

**Thưởng/mở:** luống trồng, bảo quản hạt, Q08. Không cần chờ cây trưởng thành để qua nhiệm vụ. Sau 30 phút hoạt động cây có thể thu 3 thực phẩm thô và 1 hạt; có thể gieo và tưới lại.

## Q08 — Tìm Duy (mở Cấp 8)

**Mở:** Q07; có tín hiệu từ rìa rừng.

1. Theo ba dấu mốc của Duy; dấu vết không mất theo thời gian.
2. Chọn đường vòng an toàn hoặc lối ngắn có thú hoang. Cả hai đường dẫn cùng điểm lưu.
3. Đưa một băng vải/đồ sơ cứu thương cho Duy (nếu chưa có, thùng cứu hộ gần đó cấp).
4. Hộ tống Duy về trại; không có sát thương tử vong cho NPC.
5. Nói chuyện về tuyến đường và xác nhận dự án Cấp 8.

**Thưởng/mở:** Duy gia nhập, điểm trinh sát, Q09. Lựa chọn tuyến chỉ thay đổi vật liệu phụ và lời thoại.

## Q09 — Đường về trại (mở Cấp 9)

**Mở:** Q08.

1. Đến đánh dấu trại, suối, vườn và điểm cứu Duy; bản đồ vùng hiển thị các điểm này.
2. Đi qua một tuyến đã mở để xác nhận nó khả dụng.
3. Dựng một mốc đường tại tuyến; tương tác xác nhận “đường mòn”.
4. Báo cáo tuyến cho Duy.
5. Nộp dự án Cấp 9.

**Thưởng/mở:** bản đồ vùng, tối đa 12 dấu tùy ý được lưu trên máy chủ và Q10. Vị trí mốc có vùng hợp lệ rộng; không yêu cầu tọa độ chính xác.

## Q10 — Bữa ăn đầu tiên (mở Cấp 10)

**Mở:** Q09; cần nơi ở và nông trại.

1. Nhận 70% chi phí dự án vào ký quỹ; nộp phần còn lại: 18 ván, 9 đá, 6 dây, 3 vải.
2. Dựng nhà kiên cố (30 ván, 12 đá, 10 dây) và vườn mở rộng (12 gỗ, 8 lá, 4 hạt); đây là chi phí riêng ngoài ký quỹ dự án.
3. Chế biến một suất ăn và đặt vào kho cộng đồng.
4. Phát hiện thú hoang bị thu hút bởi thức ăn; chọn cất thức ăn vào kho hoặc nhóm bếp lửa ở rìa trại.
5. Hoàn tất sự kiện bảo vệ trại không có permadeath; không cần giao chiến, thú sẽ rút khi thức ăn được cất hoặc bếp lửa được nhóm.
6. Chọn một dân làng phân công làm nông hoặc thu thập; xác nhận dự án Cấp 10.

**Thưởng/mở:** nhà kiên cố, vườn ổn định, phân công Duy và Q11. Sau 10 giây hoạt động để đổi việc, mỗi 10 phút hoạt động tạo một lô 3 thực phẩm thô hoặc 3 gỗ, tối đa 3 lô mỗi loại chờ nhận. Không sản xuất ngoại tuyến hoặc tiêu hao thức ăn bắt buộc.

## Q11 — Lối lên Vách Đá (mở Cấp 11)

**Mở:** Q10.

1. Chế tạo cuốc đá theo công thức.
2. Đào bỏ một mỏm đá có dấu hiệu nứt ở tuyến Tây.
3. Thu 3 quặng/đá nhiệm vụ từ điểm tài nguyên đảm bảo.
4. Đặt dây an toàn tại lối dốc (2 dây, có thùng tiếp tế) và quay lại trại.
5. Nộp dự án Cấp 11.

**Thưởng/mở:** tuyến Tây, Cấp 11 và Q12. Không tiêu hao độ bền công cụ nếu người chơi dùng đúng tool.

## Q12 — Trạm quan sát (mở Cấp 12)

**Mở:** Q11.

1. Đến khe núi và khảo sát hai điểm neo.
2. Thu hồi thấu kính từ trạm quan sát; một phần sàn sập nhưng không gây rơi chết.
3. Chế tạo/nộp vật liệu gia cố theo bản thiết kế Trạm Quan Sát.
4. Dựng cầu/dây qua khe tại điểm đã đánh dấu.
5. Kích hoạt trạm quan sát và nộp dự án Cấp 12.

**Thưởng/mở:** công thức cầu dây, thang leo và Q13. Nếu rơi khỏi lối, hồi ở điểm lưu gần trạm.

## Q13 — Nhật ký bị ướt (mở Cấp 13)

**Mở:** Q12.

1. Thu 3 trang nhật ký ở trạm.
2. Phơi/làm khô tại bếp hoặc giá phơi; tương tác theo thứ tự gợi ý trên trang.
3. Đối chiếu bản đồ tín hiệu; xác nhận vùng Đầm Xanh.
4. Nói chuyện với Linh và Duy; chọn chuẩn bị phương án cứu hộ.
5. Nộp dự án Cấp 13.

**Thưởng/mở:** bàn nghiên cứu, điểm mục tiêu An, Q14. Không có câu đố cần kiến thức ngoài trò chơi.

## Q14 — Tín hiệu dưới đầm (mở Cấp 14)

**Mở:** Q13.

1. Chế tạo bè ven bờ theo công thức mở ở Cấp 14 và mang dây cứu hộ.
2. Lên bè tại bến Đầm Xanh, điều khiển tới điểm tín hiệu; chọn **cứu An trước** hoặc **lấy pin trước**.
3. Nhánh cứu An trước: kéo An về ụ an toàn, sau đó quay lại lấy pin. Nhánh lấy pin trước: cất pin vào túi nhiệm vụ, quay lại cứu An. Cả hai đều giữ được pin và An.
4. Đưa bè về bến và lên bờ; đưa pin về trại, nạp vào máy phát và nói chuyện với An.
5. Nộp dự án Cấp 14.

**Thưởng/mở:** An gia nhập, bè, tuyến thủy; cờ `an_rescue_priority`; Q15. Cờ chỉ đổi hội thoại/độ thân thiện, không đổi vật phẩm bắt buộc.

## Q15 — Máy phát thức giấc (mở Cấp 15)

**Mở:** Q14; có máy phát và xưởng.

1. Nộp chi phí dự án Cấp 15.
2. Thu hồi 3 linh kiện phế liệu, mang 2 dây và chế tạo bộ sửa máy phát tại bàn chế tạo theo công thức mở cho Q15.
3. Phân công một người quan sát và kích hoạt máy.
4. Chọn ngắt điện khi mưa lớn hoặc duy trì tải thấp; cả hai lựa chọn an toàn.
5. Sửa một cầu chì theo chỉ dẫn, xác nhận máy phát ổn định và nộp cấp.

**Thưởng/mở:** xưởng, máy phát, Cấp 15 và Q16. Công việc thợ thủ công chưa được triển khai.

### Phạm vi bản mẫu Q12–Q15

- Các mốc và lựa chọn được kiểm tra và lưu trên máy chủ. Điểm nhiệm vụ được
  dẫn đường; bản đồ mở thêm vách đá, trạm quan sát và đầm theo tiến độ.
- Gia cố trạm tốn 6 ván, 4 dây, 2 linh kiện; cầu tốn 14 gỗ, 8 dây. Nhiệm vụ
  cấp 14 đóng bè bằng 12 ván, 4 dây, 2 vải và chuẩn bị thêm 1 dây cứu hộ.
- Dự án cấp 15 cấp vào ký quỹ 49 ván, 17 quặng sắt, 9 linh kiện; người chơi
  nộp thêm 21 ván, 7 quặng và 3 linh kiện. Thùng nhiệm vụ cấp 7 quặng và
  12 linh kiện cho phần còn thiếu, bộ sửa và xưởng. Xưởng tốn thêm 16 ván,
  8 đá, 6 linh kiện; bộ sửa tốn 3 linh kiện và 2 dây.
- Ba trang nhật ký Q13 được lưu riêng, phải thu đủ trước khi làm khô và có thể
  đọc lại trong hành trang sau khi trao đổi với Linh; bản lưu cũ được khôi phục.
- Q14 yêu cầu đưa An tới bờ an toàn trước khi tiếp tục theo thứ tự đã chọn;
  An đi theo nhân vật bằng hiệu ứng hộ tống. Pin được lưu trong túi nhiệm vụ,
  chỉ mất khỏi túi khi giao ở trại; bản lưu cũ đang giữ pin được khôi phục.
- Đây là tuyến tương tác bản mẫu: bè điều khiển được trong vùng đầm, có thể
  rời và lên lại tại bến; máy chủ chặn đi bộ vượt qua vùng nước. Lái bè thủ
  công có tăng tốc và trôi chậm khi nhả phím, dừng khi mất tiêu điểm; tự đi
  vẫn dùng điều hướng cũ. Quán tính tính ở máy khách, chưa có vật lý nước.
  Khe núi chưa có rơi/điểm lưu vật lý. Nhật ký,
  sơ cứu và cầu chì là các bước tương tác, chưa có trò chơi nhỏ; lựa chọn mưa
  được lưu nhưng chưa mô phỏng lưới điện hay thời tiết tương ứng.

## Q16 — Phiến đá sau mưa (mở Cấp 16)

**Mở:** Q15.

1. Khảo sát phiến đá lộ ra sau mưa.
2. Chụp/ghi ba ký hiệu bằng sổ tay; không cần mang công cụ hiếm.
3. An diễn giải chúng thành đường nước và các mốc quan sát.
4. Đặt một điểm khám phá trên bản đồ và đi tới mốc đầu.
5. Nộp dự án Cấp 16.

**Thưởng/mở:** sổ tay khảo sát, vùng Trung Tâm trên bản đồ ở trạng thái mờ, Q17.

## Q17 — Con đường không bị lũ cắt (mở Cấp 17)

**Mở:** Q16.

1. Thu gỗ bền tại điểm tài nguyên đánh dấu.
2. Dựng cầu bền qua lối nước; bản thiết kế chỉ hiện sau khi khảo sát hai bờ.
3. Đặt kho trung chuyển và chuyển một nhóm vật liệu thường vào kho.
4. Kiểm tra tuyến trong mưa nhỏ; nếu cầu hỏng, sửa bằng kit nhiệm vụ miễn phí.
5. Nộp dự án Cấp 17.

**Thưởng/mở:** kho trung chuyển, tuyến vận tải, Q18. Kho trung chuyển không sinh vật phẩm tự động.

## Q18 — Nơi trú ẩn cũ (mở Cấp 18)

**Mở:** Q17; có báo hiệu cứu nạn phía Nam.

1. Theo tín hiệu đến nơi trú cũ và mở cửa bằng công tắc cơ học.
2. Thu vật tư y tế trong khu khô; hồ sơ bị ướt cần giữ trong túi nhiệm vụ.
3. Tìm Mai ở phòng phụ và đưa bộ sơ cứu; nếu chưa có, hộp y tế cạnh cửa cấp vật phẩm.
4. Hộ tống Mai ra ngoài; không có lựa chọn bỏ Mai.
5. Đưa Mai về trại, đọc hồ sơ và nộp dự án Cấp 18.

**Thưởng/mở:** Mai gia nhập, trạm y tế, Q19. Hồ sơ không thể bị mất/bán.

## Q19 — Sương trên cao nguyên (mở Cấp 19)

**Mở:** Q18.

1. Chế tạo áo giữ ấm theo công thức mở ở Cấp 19 hoặc mượn áo nhiệm vụ từ Mai.
2. Mang thức ăn nóng, dây và mốc đường; giao diện báo nguy cơ lạnh/sương.
3. Đặt ba mốc đường tới điểm cảm biến; mốc hiển thị qua sương.
4. Thu hồi khối cảm biến hiệu chuẩn.
5. Đưa khối về trại và nộp dự án Cấp 19.

**Thưởng/mở:** lò nung, công thức kim loại/thủy tinh phù hợp cấp, Q20. Không có sát thương lạnh gây chết trong nhiệm vụ.

## Q20 — Bản ghi của người vận hành (mở Cấp 20)

**Mở:** Q19.

1. Dùng lò nung để sản xuất 4 thỏi sắt cho giá đọc dữ liệu.
2. Có 8 ván và 2 linh kiện phế liệu; chế tạo rồi đặt giá đọc dữ liệu tại trại.
3. Khôi phục ba đoạn bản ghi; đoạn thứ hai giải thích tháp quan sát thời tiết nhưng không tạo bão.
4. Nộp chi phí dự án Cấp 20 và xây/kiểm tra tuyến giữa trại với Cao Nguyên.
5. Xác nhận dự án Cấp 20.

**Thưởng/mở:** đội tuần tra, xưởng nâng cao, Q21. Lỗi dữ liệu có thể thử lại vô hạn.

### Trạng thái bản mẫu Q16–Q20

- Máy chủ lưu và xác thực thứ tự, vị trí, nguyên liệu và ký quỹ cấp 20; bản lưu
  cũ cấp 15 mở Q16. Các địa điểm có chỉ dẫn, Mai xuất hiện và đi theo về trại.
  Q16 yêu cầu đặt mốc tuyến lũ trên bản đồ trước khi xác nhận; bản đồ hiển thị
  vùng Trung Tâm chưa khảo sát sau Q16, rồi hiển thị
  những địa điểm mới theo tiến độ; bản đồ không giới hạn đường đi vật lý.
- Kho trung chuyển có 24 ô, cho phép gửi/rút vật liệu và đồ tiếp tế tại chỗ;
  3 gỗ nhiệm vụ có thể lấy lại. Q19 có sương thị giác gần cao nguyên và ba mốc
  phát sáng được lưu; lạnh không gây sát thương. Q17 đánh dấu cầu hỏng sau kiểm tra,
  cấp bộ sửa nhiệm vụ miễn phí và tiêu thụ khi sửa; đây là mô phỏng, không có
  vật lý cầu hoặc mưa. Mai cấp áo có thể mặc cùng suất ăn và dây nhiệm vụ được
  bảo vệ; bước chuẩn bị và các mốc yêu cầu mang chúng, vật tư được hoàn khi về trại.
  Có thể tự may áo tại xưởng bằng 4 vải, 2 dây và 6 lá khi Q19 mở
  (sau khi đạt cấp đảo 18), hoặc mặc áo mượn từ Mai. Khối cảm biến được lưu
  bảo vệ khi thu hồi và được lắp vào giá đọc ở Q20. Chưa mô phỏng ảnh hưởng
  của nhiệt độ.
- Lò nung có công thức luyện sắt và kim loại tinh lặp lại; nhiệm vụ cấp đất sét
  và than để xây theo bản thiết kế. Sau Q18 có trạm y tế chế băng vải từ vải và
  nước sạch; chưa có hệ thống điều trị chung. Hồ sơ nơi trú và ba bản ghi
  người vận hành được lưu riêng, không thể bán và đọc lại trong hành trang
  sau các bước tương ứng; chưa có minigame khôi phục dữ liệu. Sau cấp 20 có thể
  phân công Duy tuần tra; trong Q23 Duy đi theo người chơi khi được phân công,
  nhưng chưa có tuyến tuần tra tự động hay chiến đấu.

## Q21 — Cửa vào Trung Tâm (mở Cấp 21)

**Mở:** Q20; có bản đồ mốc quan sát.

1. Đi theo các mốc đá vào rìa Trung Tâm.
2. Khảo sát cấu trúc sụt lún và tìm lối vào không có điện.
3. Chế tạo trạm tiền tiêu theo công thức mở ở Cấp 21; chọn vị trí trong một vòng hợp lệ.
4. Cô lập nguồn cũ bằng cần gạt, không bật tháp.
5. Nộp dự án Cấp 21.

**Thưởng/mở:** vùng Trung Tâm, trạm tiền tiêu, Q22. Nhiệm vụ lưu điểm lưu ở cửa vào.

## Q22 — Bộ điều hướng dưới rạn (mở Cấp 22)

**Mở:** Q21.

1. Dùng bè ven bờ hoặc chế tạo thuyền khảo sát nhỏ theo công thức mở ở Cấp 22.
2. Đến rạn theo tuyến an toàn; cảnh báo đá ngầm hiện trên bản đồ.
3. Lặn nông tại điểm cố định và lấy bộ điều hướng từ thùng thiết bị.
4. Để rạn không bị khai thác; không có nhiệm vụ phá san hô.
5. Trả bộ phận về trạm tiền tiêu và nộp dự án Cấp 22.

**Thưởng/mở:** thuyền nhỏ, lặn nông, Q23. Nếu người chơi không thể điều khiển thuyền, có nút kéo về bến.

## Q23 — Lõi nguồn trong mỏ (mở Cấp 23)

**Mở:** Q22.

1. Mở lối mỏ cũ ở Vách Đá và kiểm tra kết cấu.
2. Dựng hai thanh chống theo điểm tương tác.
3. Dùng xe kéo hoặc mang lõi nguồn về kho tiền tiêu; cả hai cách hợp lệ.
4. Duy có thể đi theo nếu phân công tuần tra; không phải điều kiện.
5. Nộp dự án Cấp 23.

**Thưởng/mở:** xe kéo hàng, gia cố hầm, lõi nguồn gắn với nhiệm vụ, Q24.

## Q24 — Bộ giảm chấn sống (mở Cấp 24)

**Mở:** Q23; An đã gia nhập.

1. An phân tích ba mẫu thực vật được đánh dấu.
2. Chọn lấy mẫu giới hạn hoặc nhân giống tại nhà kính. Không có lựa chọn thu hoạch cạn kiệt.
3. Dựng nhà kính nhỏ và gieo mẫu; chi phí công trình theo bản thiết kế.
4. Thu vật liệu sinh học đầu tiên bằng tương tác nhiệm vụ; An dùng nó để chế tạo bộ giảm chấn. Công thức chế biến thường mở ở Cấp 24, không cần có trước khi hoàn tất Q24.
5. Nộp dự án Cấp 24.

**Thưởng/mở:** nhà kính, vật liệu sinh học, cờ `ecosystem_method`; Q25. Cờ chỉ ảnh hưởng đối thoại/khoản thưởng phụ.

## Q25 — Ba bộ phận, một quyết định (mở Cấp 25)

**Mở:** Q24; đủ bộ điều hướng, lõi nguồn và bộ giảm chấn.

1. Nộp chi phí dự án Cấp 25.
2. Đưa ba bộ phận đến tháp và lắp vào đúng vị trí.
3. Kiểm tra mạch; không gạt công tắc khởi động.
4. Phát hiện tín hiệu ngoài khơi; ghi lại cường độ nhưng chưa phát đáp.
5. Họp với Linh, Duy, An và Mai; xác nhận quyết định “thu thập thêm dữ liệu”.
6. Nộp Cấp 25.

**Thưởng/mở:** khu dân cư hoàn chỉnh, thủy thủ/lính gác tự nguyện dạng vai trò dân làng, Q26.

## Q26 — Đường điện an toàn (mở Cấp 26)

**Mở:** Q25.

1. Chế tạo 3 bộ cách điện (mỗi bộ: 2 vải + 1 nhựa cây).
2. Dựng ba cột điện từ trại đến tháp (mỗi cột: 2 ván + 1 dây + 1 linh kiện phế liệu).
3. Lắp công tắc ngắt ở trại và tiền tiêu.
4. Cấp điện theo tải thấp; khi có cảnh báo, dùng công tắc để cô lập nhánh.
5. Nộp dự án Cấp 26.

**Thưởng/mở:** mạng điện và máy phát ổn định; Q27. Cột điện không bị phá bởi bão ở phần chơi ngoài nhiệm vụ.

## Q27 — Lời giải trong sương (mở Cấp 27)

**Mở:** Q26.

1. Theo dữ liệu cảm biến lên Cao Nguyên Sương.
2. Mở kho dữ liệu bằng cách đối chiếu nhật ký Q13, dữ liệu cảm biến Q20 và chẩn đoán bộ phận Q25; đây là các cờ nhiệm vụ đã lưu, không phải vật phẩm có thể rơi/mất.
3. Xem bản ghi: người vận hành tắt tháp để tránh hiệu chỉnh sai; trạm không tạo bão.
4. Chọn chế độ thử nghiệm “quan sát thụ động”, ghi lại nhưng chưa kích hoạt.
5. Nộp dự án Cấp 27.

**Thưởng/mở:** bản thiết kế hiệu chuẩn, ba chế độ vận hành, Q28.

## Q28 — Diễn tập trước bão (mở Cấp 28)

**Mở:** Q27.

1. Mở bảng ứng phó; chọn nơi trú, kho, vườn và trạm y tế làm điểm cần bảo vệ.
2. Phân công tối đa ba người vào vai trò hỗ trợ; thiếu dân làng không khóa nhiệm vụ.
3. Kiểm tra nước/thức ăn và lấy kit sửa chữa tại kho.
4. Chạy diễn tập có cảnh báo 2 phút trước; sửa một hạng mục giả lập.
5. Nói chuyện với Mai để xác nhận không ai bị thương và nộp dự án Cấp 28.

**Thưởng/mở:** cảnh báo bão và bản thiết kế gia cố; Q29. Thất bại diễn tập chỉ yêu cầu chạy lại, không mất vật liệu.

## Q29 — Cuộc họp cuối (mở Cấp 29)

**Mở:** Q28; bốn nhân vật chủ chốt ở trại.

1. Nói chuyện với Linh (cứu hộ), An (bảo tồn), Duy (chuẩn bị), Mai (an toàn).
2. Chọn hướng ưu tiên: `RESCUE`, `PRESERVE` hoặc `BALANCED`.
3. Chọn đáp án xác nhận; giao diện nêu hệ quả trước khi ghi lựa chọn.
4. Hoàn thành bộ chuẩn bị cho phương án:
   - `RESCUE`: kiểm tra ăng-ten và pin dự phòng.
   - `PRESERVE`: kiểm tra công tắc ngắt và thiết bị quan trắc.
   - `BALANCED`: hoàn thành cả hai bước; vật liệu còn thiếu có thùng đảm bảo tại tháp.
5. Nộp dự án Cấp 29.

**Thưởng/mở:** cờ `tower_policy`, đối thoại tương ứng, Q30. Lựa chọn có thể đổi trước khi Q30 kích hoạt; không có nhánh thất bại.

## Q30 — Bình minh do chính mình chọn (mở Cấp 30)

**Mở:** Q29; Trạm Khí Tượng đã lắp ráp và nguồn điện an toàn.

1. Xem cảnh báo trước khi hoàn tất: ở Cấp 30, bảo hộ tân thủ kết thúc và chuyến biển có thể gặp cướp biển NPC; đảo chính không bị đột kích và PvP vẫn đóng. Xác nhận tiếp tục.
2. Chọn `tower_policy`; máy chủ kiểm tra cấu hình và đóng các công tắc không dùng.
3. Kích hoạt tháp theo kịch bản ngắn; đọc ba chỉ số hệ thống và phản hồi bằng nút điều khiển.
4. Nếu chỉ số vượt ngưỡng, tắt tự động; đây là một tình huống hướng dẫn, không thể làm hỏng đảo.
5. Nộp chi phí dự án tại Bảng Kế Hoạch và xác nhận nâng lên Cấp 30; máy chủ lưu cấp trước khi mở bất kỳ chức năng giao dịch nào.
6. Nhận tín hiệu từ thuyền trưởng Vân, nói chuyện và sửa cầu tàu.
7. Dùng bản thiết kế Q30 để hoàn thành xưởng đóng tàu và bến cảng an toàn.
8. Đóng một thuyền hàng và một tàu tuần tra căn bản; phân công 2 dân làng làm thủy thủ, chuẩn bị 2 suất ăn.
9. Chạy chuyến biển hướng dẫn bằng thuyền hàng: chọn tuyến an toàn, né cảnh báo cướp biển NPC và quay về bến. Hướng dẫn không làm mất hàng.
10. Mở chợ. Hướng dẫn tạo tin đăng bán thử với hàng hóa không khóa; tin đăng bán có thể hủy và hoàn vật phẩm. Không cần người chơi khác trực tuyến để hoàn tất hướng dẫn.

**Kết quả:** Cấp Đảo 30, Trạm Khí Tượng hoạt động, thuyền và giao dịch mở; cờ `mvp_campaign_complete`. Người chơi giữ đảo làm quê nhà. Không mở PvP và không có cuộc tấn công bất ngờ.

### Trạng thái bản mẫu Q21–Q30

- Các tương tác Q21–Q29 được máy chủ xác thực theo thứ tự và vị trí; lựa chọn
  vận chuyển, bảo tồn và ưu tiên được lưu. Dự án cấp 25 có ký quỹ và vật tư
  đảm bảo. Q30 có cảnh báo, xác nhận lựa chọn và chi phí trước khi lên cấp 30.
- Nhà kính có gieo, tưới và tăng trưởng theo thời gian chơi; mẫu và bộ giảm
  chấn, bộ điều hướng và lõi nguồn nhiệm vụ được lưu riêng, không thể bán.
  Hành trang hiển thị những vật phẩm nhiệm vụ này riêng với vật phẩm thường.
  Q23 có hai điểm chống mỏ riêng và hiển thị các thanh chống đã dựng; sau khi
  mở lối, hai vách mỏ chặn người chơi và xe nhưng chưa mô phỏng sập hầm.
  Sau khi lấy lõi, có thể đổi giữa mang và
  kéo xe. Vị trí xe và dây kéo được máy chủ lưu và kiểm tra va chạm với cây,
  đá, quặng, vách hang, vách mỏ và biên đảo; có thể chuyển sang mang nếu xe bị kẹt.
  Khi hồi sinh, lõi được giữ an toàn và tự chuyển sang mang tại trại.
  Đây là mô hình đơn giản, chưa xét va chạm với mọi công trình hoặc vật lý đầy đủ.
  Các bộ phận được tiêu thụ khi lắp vào tháp. Đường điện có hai công tắc;
  tải, dòng và điện áp được tính từ nguồn, điện trở đường dây và các nhánh.
  Thử tháp tăng tải qua ba mức và tự ngắt nhánh khi vượt ngưỡng; lỗi nhánh
  làm tăng dòng cho đến khi được cô lập. Đây là mạch điện một chiều đơn giản,
  chưa mô phỏng mọi công trình hoặc thiết bị thực tế. Ba cột Q26 đã dựng được
  hiển thị tại trại, tiền tiêu và tháp; ba bộ cách điện được lưu bảo vệ và
  lắp lần lượt vào từng cột. Dây hiển thị giữa các cột đã dựng, nhưng không
  mô phỏng hình học dây điện hoặc truyền tải điện thực tế.
- Có thể đổi phương án tại bảng kế hoạch trước khi kích hoạt tháp; nếu phương
  án mới cần bước Q29 chưa làm, phải hoàn thành bước đó trước khi kích hoạt.
- Q22 yêu cầu dùng bè để tới rạn, lặn tại điểm cố định trong tối đa 30 giây
  chơi hoạt động và có thể lặn lại; nút kéo bè đưa người chơi về bến mà không
  xóa tiến độ. Bản lưu cũ đã tới rạn trước thay đổi vẫn có thể tiếp tục.
- Kho dữ liệu Q27 kiểm tra tiến độ nhật ký, bản ghi và chẩn đoán; bản ghi cuối
  có thể đọc lại trong hành trang. Việc đối chiếu chưa có minigame.
- Đây chưa phải triển khai đầy đủ kịch bản: bè và một số công trình chưa có
  mô phỏng đầy đủ, công trình còn dùng mô hình tạm. Diễn tập
  có cảnh báo hai phút thời gian chơi và bước sửa giả lập. Có thể lưu tối đa
  ba phân công hỗ trợ sau khi kiểm tra bốn điểm; dân làng đứng tại vị trí tương ứng trong diễn tập,
  với bộ sửa chữa nhiệm vụ được lưu riêng; sau hai phút phải đến đúng điểm đã
  chọn để sửa.
  Công việc và sửa chữa vẫn là mô phỏng.
  Sau khi nâng cấp có thể gặp Vân, dựng mô hình xưởng, bến cùng hai thuyền,
  chọn hai dân làng đã gia nhập khác nhau làm thủy thủ, chuẩn bị hai suất ăn và đi chuyến hướng dẫn.
  Máy chủ lưu vị trí, giới hạn tốc độ và kiểm tra đường đi tránh đá ngầm và cướp biển.
  Việc chọn thủy thủ được xác thực theo cờ gia nhập hoặc nhiệm vụ cứu hộ đã
  hoàn thành trong bản lưu cũ.
  Phải tới đích rồi quay về, không mất hàng. Tàu và chướng ngại xuất hiện trong
  cảnh đảo; người chơi có thể đóng bảng biển, chọn cảnh chính rồi giữ phím để
  lái tám hướng theo các bước nhỏ được xác nhận, hoặc dùng bảng biển riêng.
  Khi đang đi biển không thể di chuyển hay thực hiện hành động trên đảo.
  Trước khi tới đích có thể lái về bến, dừng chuyến và xuất phát lại với hàng
  cùng suất ăn đã chuẩn bị; chỉ hoàn thành chuyến khi tới đích và quay về.
  Thuyền hàng có khoang 12 ô lưu trên máy chủ: có thể xếp hoặc dỡ vật liệu và
  đồ tiếp tế tại bến khi tàu không ở ngoài biển. Hàng giữ nguyên trong chuyến
  đi; vật phẩm nhiệm vụ không được chuyển vào khoang.
  Trong bảng biển có thể chọn lái quán tính arcade: W tiến, S giảm tốc rồi
  lùi, A/D bẻ lái, Shift tăng tốc độ tiến tối đa và Space phanh cả hai chiều;
  gió hướng đông ảnh
  hưởng tốc độ tối đa. Máy chủ lưu hướng, tốc độ và độ trượt ngang khi bẻ lái,
  dừng khi chạm nguy hiểm
  và không tự di chuyển khi ngừng gửi điều khiển. Lái theo hướng cũ vẫn là
  mặc định. Chế độ này không mô phỏng sóng hay thủy động lực học; lên và xuống
  tàu vẫn là chuyển trạng thái, chưa có đi bộ lên tàu. Sau chuyến
  hướng dẫn, chợ cho phép đăng bán, mua, hủy và nhận hàng hoàn; có hợp đồng
  NPC đổi vật liệu lấy Hải Tệ. Hai bên phải đạt cấp 30 và hoàn thành chuyến
  biển. Danh sách trong chợ hiển thị người khác đang mở chợ cảng theo thời
  gian thực, tôn trọng chặn và ẩn. Bến 3D dùng nhân vật đại diện tạm, vị trí do máy chủ
  kiểm tra và chỉ lưu trong bộ nhớ của một instance. Q30 hoàn thành và lưu
  `campaignCompleted` sau khi chuyến hướng dẫn đến đích rồi quay về. Một lượt
  Playwright với tài khoản mới đã hoàn thành Q01–Q30 và xác nhận trạng thái sau
  tải lại; các cơ chế thế giới vẫn còn giới hạn nêu trên.

## Thoại và cảnh bắt buộc

Đây là thoại màn hình/phụ đề khởi điểm, có thể biên tập câu chữ sau chơi thử nhưng không đổi ý nghĩa lựa chọn hoặc trạng thái nhiệm vụ. Không yêu cầu thu lời thoại thu âm để hoàn tất MVP.

| Nhiệm vụ | Nhân vật/cảnh | Nội dung hoặc lựa chọn phải thể hiện |
|---|---|---|
| Q01 | Hướng dẫn môi trường | “Trời sắp tối. Tìm nền đất cao, dựng chỗ trú trước khi đi xa.” |
| Q02 | Nhật ký người chơi | “Nước trong chưa chắc đã uống được. Đun sôi rồi đánh dấu đường về.” |
| Q03 | Linh | “Tôi nghe thấy tiếng người… Nếu bạn nghe được tôi, đừng đi tiếp một mình.” |
| Q04 | Bản ghi vô tuyến | “Đừng bật tháp. Hãy tìm hiểu nó trước.” |
| Q05 | Linh trước bão | “Chúng ta còn hai phút. Chọn thứ cần bảo vệ nhất; kho kín thì thức ăn sẽ an toàn.” |
| Q06 | Nhật ký đường đi | “Nước lên nhanh hơn lúc chúng ta tới. Dây vịn phải giữ được cả hai chiều.” |
| Q07 | Ghi chú trong vườn | “Giữ lại hạt giống. Thức ăn hôm nay quan trọng, nhưng vụ mùa sau cũng vậy.” |
| Q08 | Duy | “Tôi có thể tự đi. Nhưng nếu cả nhóm cùng về, ta sẽ không mất dấu thêm ai.” |
| Q09 | Duy | “Một con đường tốt không phải đường nhanh nhất; đó là đường mà mọi người đều quay về được.” |
| Q10 | Họp cộng đồng | “Lần đầu tiên chúng ta ăn cùng nhau. Hãy cất phần còn lại trước khi mùi thức ăn kéo thú tới.” |
| Q11 | Duy | “Vách đá có đường lên. Đừng bước lên chỗ nứt chỉ vì nó gần hơn.” |
| Q12 | Trạm quan sát | “Sàn bên trái đã yếu. Gia cố điểm neo rồi mới mang thấu kính ra.” |
| Q13 | Linh đọc nhật ký | “Trạm Khí Tượng có thật. Nhưng đoạn ghi âm không nói ai đã tắt nó.” |
| Q14 | An, tại đầm | “Pin ở phía kia. Tôi đang bị kẹt. Bạn muốn lấy pin trước hay đưa tôi ra trước?” Cả hai lựa chọn đều giữ được An và pin. |
| Q15 | An sau khi máy phát chạy | “Cơn mưa đến đúng lúc máy bật, nhưng trùng thời điểm không chứng minh máy gây ra nó.” |
| Q16 | An | “Đây là dấu đường nước, không phải lời nguyền. Có người đã muốn để lại chỉ dẫn.” |
| Q17 | Duy | “Nếu cầu chỉ đứng vững khi trời đẹp thì nó chưa phải tuyến tiếp tế.” |
| Q18 | Mai | “Hồ sơ có thể chờ. Người bị thương thì không.” |
| Q19 | Mai | “Đánh dấu đường về trước khi sương dày. Đừng để chiếc hộp cảm biến biến thành cái bẫy.” |
| Q20 | Bản ghi người vận hành | “Chúng tôi tắt tháp vì không thể chứng minh phép hiệu chuẩn là an toàn.” |
| Q21 | Duy | “Lối vào đã lộ ra. Ta sẽ vào từng đoạn, kiểm tra nguồn điện rồi mới tiến sâu.” |
| Q22 | An | “Rạn san hô giữ bờ biển sống. Lấy thiết bị, đừng lấy cả rạn.” |
| Q23 | Duy | “Chống hầm trước. Lõi nguồn không đáng để đổi lấy một người bị vùi lấp.” |
| Q24 | An | “Ta có thể lấy một mẫu nhỏ hoặc nhân giống trong nhà kính. Không cần phá khu cây tự nhiên.” |
| Q25 | Linh và Duy | Linh: “Ta đã có đủ bộ phận.” Duy: “Vậy càng phải biết rõ trước khi bật.” |
| Q26 | Linh | “Đường điện có thể ngắt ở hai đầu. Nếu một nhánh lỗi, cả khu định cư vẫn an toàn.” |
| Q27 | Bản ghi cuối | “Tháp không tạo ra bão. Nó chỉ có thể khiến chúng tôi hiểu sai những gì đang đến.” |
| Q28 | Mai | “Diễn tập chỉ có ích nếu ta sửa điều vừa phát hiện, không phải nếu ta chỉ đánh dấu đã xong.” |
| Q29 | Cuộc họp cộng đồng | `RESCUE`: “Phát tín hiệu mạnh, rồi tắt.” `PRESERVE`: “Giữ tháp im lặng và tiếp tục quan sát.” `BALANCED`: “Phát có giới hạn, theo dõi và tự ngắt khi vượt ngưỡng.” |
| Q30 | Vân tại bến | “Tín hiệu của các bạn đã tới được ngoài khơi. Tôi không mang tàu cứu hộ, nhưng có thể mở một tuyến hàng.” Cảnh báo trước khi đi biển phải nhắc: nguy cơ NPC chỉ ở hành trình, đảo quê nhà vẫn an toàn, PvP chưa mở. |

## Nhiệm vụ phụ MVP

Nhiệm vụ phụ không phải điều kiện tăng cấp. Mỗi nhiệm vụ chỉ mở sau khi có nhân vật/công trình liên quan; phần thưởng là vật liệu thường, trang trí hoặc hội thoại.

| ID | Mở khi | Mục tiêu | Phần thưởng |
|---|---|---|---|
| `SIDE_DROPS` | Q02 | Thu hồi 3 mảnh dù trong vùng khởi đầu | Nguyên liệu cứu hộ, nhật ký |
| `SIDE_MEAL` | Q07 | Nấu món ăn từ nguyên liệu vùng; có phương án thay thế ở mọi vùng | Công thức món ăn và đối thoại |
| `SIDE_TRAIL` | Q09 | Đánh dấu một tuyến an toàn và dựng biển chỉ đường | Vật liệu xây dựng |
| `SIDE_NATIVE_GARDEN` | Q16 | Cùng An nhân giống cây bản địa trong nhà kính nhỏ | Hạt giống/trang trí, không phải vật liệu cấp |
| `SIDE_REPAIR_BOAT` | Q22 | Sửa thuyền khảo sát cũ và hoàn tất một chuyến gần bờ | Ngoại hình thuyền, vật liệu thường |

## Tiêu chí kiểm thử nhiệm vụ

- Có thể chơi Q01–Q05 ở cả bốn vùng tiếp đất mà không cần vật phẩm chỉ có ở vùng khác.
- Q14 có thể hoàn tất với cả hai thứ tự cứu người/lấy pin; An không bị mất.
- Q24 cho phép lựa chọn khai thác có giới hạn hoặc nhân giống và cả hai mở Q25.
- Q29 có đủ ba phương án, lưu đúng lựa chọn sau kết nối lại và không khóa Q30.
- Q30 cảnh báo rõ về Cấp 30 trước xác nhận; không có lệnh PvP được chấp nhận.
- Thoát trò chơi giữa bất kỳ mục tiêu nào rồi vào lại vẫn giữ tiến độ đã xác nhận.
- Gửi lặp sự kiện hoàn tất hoặc nhận thưởng không tạo vật phẩm/cấp trùng.
