# Danh mục mô hình 3D

## Mục đích và trạng thái

Danh mục này chốt mô hình cho bản mẫu/MVP, ưu tiên mô hình ít đa giác chạy trực tiếp với Babylon.js và có giấy phép sử dụng rõ ràng. Các mô hình Kenney và KayKit được trích nguyên trạng; các mô hình Quaternius được giữ ở định dạng GLTF gốc. Chưa chỉnh sửa hoặc nén Meshopt/KTX2. Cần kiểm tra trực quan trong cảnh Babylon.js, tỉ lệ, va chạm và ngân sách tải trước khi phát hành.

Tài nguyên đã tải nằm trong `assets/models/`. Chỉ tải các mô hình được chọn vào trò chơi; không nạp toàn bộ thư viện khi khởi động.

## Nguồn và giấy phép

| Gói | Phiên bản | Nguồn chính thức | Giấy phép |
|---|---:|---|---|
| Mini Characters | 2.0 | [kenney.nl/assets/mini-characters](https://kenney.nl/assets/mini-characters) | CC0 1.0; dùng thương mại được, ghi công không bắt buộc |
| Nature Kit | 2.1 | [kenney.nl/assets/nature-kit](https://kenney.nl/assets/nature-kit) | CC0; dùng thương mại được, ghi công không bắt buộc |
| Survival Kit | 2.0 | [kenney.nl/assets/survival-kit](https://kenney.nl/assets/survival-kit) | CC0 1.0; dùng thương mại được, ghi công không bắt buộc |
| Pirate Kit | 11/2023 | [quaternius.com/packs/piratekit.html](https://quaternius.com/packs/piratekit.html) | CC0 1.0; dùng thương mại được, ghi công không bắt buộc |
| Ultimate Animated Animal Pack | 07/2021 | [quaternius.com/packs/ultimateanimatedanimals.html](https://quaternius.com/packs/ultimateanimatedanimals.html) | CC0 1.0; dùng thương mại được, ghi công không bắt buộc |
| Ultimate Space Kit | — | [Thư mục mô hình chính thức](https://drive.google.com/drive/folders/17F8HlI2zPTlo32aieW5YPPwOk78xo-2m) | CC0 1.0; giữ `LICENSE.txt` cạnh mô hình |
| Poly Pizza (mô hình chọn lọc) | — | [poly.pizza](https://poly.pizza/) | Hỗn hợp CC BY 3.0 và CC0; xem [ATTRIBUTION.txt](../assets/models/poly-pizza/ATTRIBUTION.txt) |
| Factory Kit | 3.0 | [kenney.nl/assets/factory-kit](https://kenney.nl/assets/factory-kit) | CC0 1.0; GLB dùng chung `Textures/colormap.png`; giữ `LICENSE.txt` |
| KayKit : Resource Bits | 1.0 FREE | [itch.io](https://kaylousberg.itch.io/resource-bits) | CC0 1.0; GLTF + BIN và bản đồ kết cấu tổng hợp; giữ `License.txt` |
| KayKit : Restaurant Bits | 1.0 FREE | [itch.io](https://kaylousberg.itch.io/restaurant-bits) | CC0 1.0; GLTF + BIN và bản đồ kết cấu tổng hợp; giữ `License.txt` |
| KernelCAD Shipyard (mô hình chọn lọc) | — | [kernelcad.com/catalog/shipyard](https://kernelcad.com/catalog/shipyard/) | CC0 1.0; GLB tải công khai; lưu URL nguồn từng mô hình trong `assets/models/kernelcad-shipyard/LICENSE.txt` |
| KernelCAD Mission Kit (mô hình chọn lọc) | — | [kernelcad.com/catalog](https://kernelcad.com/catalog/) | CC0 1.0; GLB tải công khai từ các kit Outdoor Gear, Medical, Electronics, Office, Lighting, Marine, Photo and Video Studio, Solar Energy và Terrain; lưu URL nguồn trong `assets/models/kernelcad-quest-kit/LICENSE.txt` |
| Mở rộng đảo (mô hình chọn lọc) | 12/2026 | Các trang mô hình [Poly Pizza](https://poly.pizza/) được liệt kê trong [ATTRIBUTION.txt](../assets/models/island-expansion/ATTRIBUTION.txt) | CC BY 3.0 và CC0 tùy mô hình; giữ ghi công CC BY khi phân phối |

Giữ tệp giấy phép cạnh mô hình của từng gói và giữ nguyên [ATTRIBUTION.txt](../assets/models/poly-pizza/ATTRIBUTION.txt) khi phân phối các mô hình Poly Pizza. Ghi công Kenney, Quaternius và Kay Lousberg trong mục ghi công của trò chơi vẫn được khuyến khích. Bản ZIP gốc Nature Kit và Survival Kit hiện nằm ở thư mục gốc dự án; chỉ các tệp cần cho MVP được giải nén vào `assets/models/`.

## Nhân vật

Các mô hình Mini Characters là nhân vật ít đa giác tỉ lệ chibi, có 32 đoạn hoạt ảnh nhúng trong từng GLB (gồm idle, walk, sprint, jump, crouch, pick-up, interact và các động tác khác). GLB dùng chung kết cấu `Textures/colormap.png`, đã được chép vào cùng thư mục pack; không cần tải thêm FBX.

| Nhân vật / vai trò | Mô hình | Ghi chú |
|---|---|---|
| Người chơi, lựa chọn nam | `assets/models/kenney-mini-characters/character-male-a.glb` | Mô hình mẫu cho lựa chọn ngoại hình nam |
| Người chơi, lựa chọn nữ | `assets/models/kenney-mini-characters/character-female-a.glb` | Mô hình mẫu cho lựa chọn ngoại hình nữ |
| Linh — kỹ thuật viên vô tuyến | `assets/models/kenney-mini-characters/character-female-b.glb` | Mẫu tạm ngoại hình; không quyết định lời thoại hay cơ chế |
| Duy — trinh sát | `assets/models/kenney-mini-characters/character-male-b.glb` | NPC có hoạt ảnh dùng sẵn |
| An — nhà sinh thái học | `assets/models/kenney-mini-characters/character-female-c.glb` | Mẫu tạm, có thể đổi biến thể |
| Mai — nhân viên y tế | `assets/models/kenney-mini-characters/character-female-d.glb` | Mẫu tạm, có thể đổi biến thể |
| Vân — thuyền trưởng thương nhân | `assets/models/kenney-mini-characters/character-female-e.glb` | Nhân vật mở từ Cấp 30 |
| Thịnh — thuyền trưởng Hải Đăng Đen | `assets/models/kenney-mini-characters/character-male-c.glb` | Dùng cho nội dung hàng hải sau MVP |

Đây là gán mô hình đề xuất để bản mẫu, không khóa giới tính, tính cách hay nội dung cốt truyện. Có thể thay biến thể mà không đổi luật trò chơi. Chỉ tải mô hình của nhân vật đang có trong cảnh; với số lượng NPC lớn hơn, cần đo chi phí hoạt ảnh và tạo LOD.

## Môi trường, tài nguyên và công trình

| Vai trò trong trò chơi | Mô hình đã chọn | Gợi ý sử dụng |
|---|---|---|
| Cây rừng nhiệt đới | `kenney-nature-kit/tree_default.glb`, `plant_bush.glb`, `grass.glb` | Cụm rừng và bụi thấp ở Nam |
| Cây dừa ven biển | `kenney-nature-kit/tree_palm.glb` | Bờ Đông; dùng nhiều instance |
| Cây lá kim | `kenney-nature-kit/tree_pineDefaultA.glb` | Cao Nguyên Sương phía Bắc |
| Nhánh/gỗ nhặt được | `kenney-survival-kit/tree-log-small.glb`; biến thể cảnh quan `kenney-nature-kit/log.glb` và `log_large.glb` | Chưa có lưới cành cây nhỏ riêng; dùng khúc gỗ nhỏ làm mẫu tạm và thay bằng mô hình cành riêng nếu cần nhận diện rõ hơn |
| Bó gỗ và ván | `kenney-survival-kit/resource-wood.glb`, `resource-planks.glb` | Vật phẩm rơi, giao diện kho và nguyên liệu đã sơ chế |
| Đá nhỏ/đá tảng | `kenney-nature-kit/rock_smallA.glb`, `rock_largeA.glb` | Tài nguyên nhặt và cụm đá cảnh quan |
| Bếp lửa | `kenney-nature-kit/campfire_logs.glb`, `kenney-survival-kit/campfire-pit.glb` | Bếp ban đầu và biến thể nâng cấp |
| Mái trú Q01 (lều lá) | `poly-pizza/Leaf_Shelter.glb` (Wood Tent 2, CircuitZ, CC0) + `kenney-survival-kit/bedroll.glb` + `kenney-nature-kit/plant_bush.glb` | Mái khung gỗ phủ lá, bên trong có ổ ngủ và hai bên có bụi lá. Kích thước phủ bì khoảng 4,2 × 3,9 × 2,4 đơn vị so với nhân vật cao 2,05; ổ ngủ dài 2,15 đơn vị. Điểm đặt cách Linh đủ để tránh chồng hình |
| Trạm Chỉ Huy Q05 | `poly-pizza/Command_Hut.glb` (Hut, Quaternius, CC0) + cột ăng-ten dựng bằng primitive | Nhà gỗ kín trên nền đá thay cho khung `structure.glb` trơ trụi; ăng-ten có đèn đỏ đánh dấu trạm liên lạc |
| Lều vải, giường, rương | `kenney-survival-kit/tent.glb`, `kenney-nature-kit/bed.glb`, `kenney-survival-kit/chest.glb` | Lều vải dành cho nội dung sau MVP; giường và rương (kho cơ bản) |
| Bàn chế tạo và công cụ | `kenney-survival-kit/workbench.glb`, `tool-axe.glb`, `tool-pickaxe.glb`, `tool-hammer.glb`, `tool-hoe.glb`, `tool-shovel.glb` | Công cụ MVP; dùng `tool-hoe.glb` cho nông trại |
| Ruộng và mùa vụ | `kenney-nature-kit/crops_dirtSingle.glb`, `crop_carrot.glb`, `crops_cornStageA.glb` đến `crops_cornStageD.glb` | Hiển thị các giai đoạn phát triển; dữ liệu thời gian thu hoạch vẫn do trò chơi quản lý |
| Hàng rào | `kenney-nature-kit/fence_planks.glb`, `fence_gate.glb` | Bao quanh khu định cư; ghép module theo lưới |
| Thuyền mở khóa đầu trò chơi biển | `kenney-nature-kit/canoe.glb` | Thuyền mẫu để kiểm tra điều khiển và tuyến biển cấp 30 |
| Thức ăn đánh bắt | `kenney-survival-kit/fish.glb` | Vật phẩm cá; không thay thế logic câu cá |
| Cầu và vượt địa hình | `kenney-nature-kit/bridge_wood.glb`, `bridge_center_wood.glb`, `bridge_side_wood.glb` | Bộ phận cầu gỗ cho nhiệm vụ mở đường; ghép thành nhịp cầu trong cảnh |
| Cảnh Q06–Q10 | Kenney Nature/Survival Kit: cầu gỗ, luống/cây trồng, rương, biển đường và nhà; nhân vật Kenney có hoạt ảnh | Bản mẫu hiển thị suối và dây vịn, các giai đoạn mùa vụ, vật tư nhiệm vụ, nhà/vườn và Duy (kể cả khi hộ tống). Đây chưa phải mỹ thuật cuối cùng |
| Hang/di tích Trung Tâm | `kenney-nature-kit/cliff_blockCave_rock.glb`, `cliff_cave_rock.glb` | Cửa hang và mảng vách đá; chưa phải bộ tàn tích kiến trúc đầy đủ |
| Nước, thu hoạch và chế biến | `kenney-survival-kit/bottle.glb`, `bottle-large.glb`, `bucket.glb`, `barrel.glb`, `campfire-fishing-stand.glb`, `fish-large.glb`, `resource-stone.glb` | Đạo cụ cho nước, câu cá, kho và tài nguyên; luật dùng/tiêu thụ do lối chơi quản lý |
| Nâng cấp nơi trú và chế tạo | `kenney-survival-kit/structure*.glb`, `workbench-anvil.glb`, `workbench-grind.glb`, các `tool-*-upgraded.glb` | Cấu kiện sàn/tường/mái gỗ và kim loại, bàn rèn/mài cùng công cụ cấp cao |
| Tàu, bến và hàng hóa | `quaternius-pirate-kit/Ship_Small.gltf`, `Ship_Large.gltf`, `Environment_Dock.gltf`, `Environment_Dock_Broken.gltf`, `Prop_Anchor.gltf`, `Prop_Barrel.gltf`, `Prop_Bucket_Fishes.gltf`, `Prop_Cannon.gltf` | Mẫu tàu giao thương/hạm đội, bến, hàng hóa và pháo để kiểm tra nội dung hàng hải mở từ cấp 30 |
| Cảng hàng hải | `poly-pizza/Shipping_Port.glb` | Mẫu cảng tổng quát CC0; dùng cùng bến và tàu Quaternius để dựng cảnh, chưa phải xưởng đóng tàu chuyên biệt |
| Xưởng đóng tàu và ụ nổi | `kernelcad-shipyard/dock-gate-caisson.glb`, `floating-drydock-pontoon-module.glb`, `dockside-work-platform.glb`, `drydock-access-stair-tower.glb`, `hull-block-fabrication-jig.glb`, `keel-block-stack.glb`, `dockside-service-hose-reel.glb` | Bảy mô hình ít đa giác CC0, tải GLB trực tiếp từ catalog KernelCAD; dùng ghép ụ nổi, khu sửa chữa và đạo cụ đóng tàu. Đây là cấu kiện/đạo cụ, không phải một công trình xưởng hoàn chỉnh |
| Cứu hộ và sinh tồn | `kernelcad-quest-kit/camping-backpack.glb`, `canteen.glb`, `first-aid-kit.glb`, `bandage-roll.glb`, `flashlight.glb`, `throw-rope-bag.glb`, `life-ring.glb`, `life-jacket.glb` | Đã dùng ba lô cho túi Q01, túi dây cho dây dù Q03 và hộp sơ cứu cạnh Duy Q08; chúng biến mất theo trạng thái thu thập. Các mô hình còn lại là ứng viên cho nước, khám phá, sơ cứu và an toàn trên nước. |
| Định hướng và nhật ký khảo sát | `kernelcad-quest-kit/map-case.glb`, `trail-compass.glb`, `binoculars.glb`, `notebook.glb`, `macro-lens.glb` | Đạo cụ cho bản đồ Q09/Q13/Q16, trạm quan sát và thấu kính Q12, ghi chép khảo sát Q16; dùng cho tương tác, không chứa sẵn nội dung nhiệm vụ |
| Vô tuyến và trạm khí tượng | `kernelcad-quest-kit/retro-radio.glb`, `irradiance-sensor.glb`, `solar-data-logger.glb` | Đã đặt cảm biến ở cao nguyên trong Q19 cho tới khi thu hồi và bộ ghi trên giá đọc sau khi xây ở Q20. Radio và các cấu kiện khác vẫn là ứng viên; đây chưa phải trạm hoàn chỉnh. |
| Di tích Trung Tâm và tuyến vượt địa hình | `kernelcad-quest-kit/ruins-column-tile.glb`, `stone-floor-tile.glb`, `stone-wall-section.glb`, `stone-arch-bridge.glb` | Bộ module CC0 để ghép khu di tích cho Q16/Q21 và cầu đá qua tuyến khảo sát; bố cục cuối cùng, rêu phủ và va chạm vẫn cần dựng trong cảnh |
| Tàu và an toàn hàng hải | `kernelcad-quest-kit/cargo-ship.glb`, `motorboat.glb`, `rescue-lifeboat.glb`, `coiled-mooring-rope.glb`, `dock-ladder.glb` | Bổ sung tàu hàng, mẫu tàu máy tuần tra, xuồng cứu hộ và phụ kiện cho Q14/Q22/Q30; các mô hình tàu là lưới tĩnh, chuyển động do trò chơi điều khiển |
| Công trình kinh tế mẫu | `quaternius-pirate-kit/Environment_House1.gltf`, `Environment_Sawmill.gltf` | Nhà và xưởng cưa mẫu tạm; không đại diện cho toàn bộ công trình mở khóa |
| Động vật hoang dã | `quaternius-ultimate-animated-animals/Deer.gltf`, `Fox.gltf`, `Wolf.gltf` | 3 mô hình có hoạt ảnh cho động vật trên đảo; cả bộ khoảng 9.2 MB và mỗi tệp chứa nhiều clip, nên cần tối ưu và giới hạn số actor đồng thời |
| Dù thả đảo | `poly-pizza/Parachute.glb` | Đạo cụ dù cho cảnh đáp xuống; mô hình không gồm nhân vật hay hoạt ảnh nhảy dù |
| Nhà kính, y tế và điện | `poly-pizza/Greenhouse.glb`, `Hospital.glb`, `Generator.glb` | Bổ sung mô hình công trình/thiết bị; bệnh viện chỉ là mẫu hình ảnh cho trạm y tế MVP |
| Trạm khí tượng và năng lượng | `quaternius-ultimate-space-kit/GeodesicDome.gltf`, `Roof_Antenna.gltf`, `Roof_Radar.gltf`, `SolarPanel_Ground.gltf` | Các GLTF tự chứa dữ liệu; ghép mái vòm, radar và ăng-ten thành trạm khí tượng, dùng pin mặt trời làm hạ tầng điện |
| Xưởng và nghiên cứu công nghiệp | `kenney-factory-kit/crane.glb`, `conveyor.glb`, `machine.glb`, `scanner-low.glb`, `screen-panel-wide.glb`, `pipe-large-long.glb`, `structure-tall.glb` | Đạo cụ CC0 cho xưởng chế tạo, nghiên cứu, đường ống và bốc dỡ hàng; cần phối cảnh với kiến trúc đảo để tránh cảm giác nhà máy quá hiện đại |
| Quặng và vật liệu chế biến | `kaykit-resource-bits/Iron_Nugget_Large.gltf`, `Copper_Nugget_Large.gltf`, `Stone_Chunks_Large.gltf`, `Wood_Log_Stack.gltf`, `Wood_Planks_Stack_Medium.gltf`, `Iron_Bars_Stack_Medium.gltf`, `Copper_Bars_Stack_Medium.gltf`, `Textiles_Stack_Large.gltf`, `Parts_Pile_Medium.gltf` | Bổ sung hình ảnh quặng, kim loại tinh luyện, vải và linh kiện phế liệu; dùng các mẫu nhiên liệu `Fuel_A_Barrel.gltf` và `Fuel_A_Jerrycan.gltf` cho máy phát / hậu cần |
| Thực phẩm và sơ chế | `kaykit-restaurant-bits/food_ingredient_{carrot,onion,potato,steak,tomato}.gltf`, `food_stew.gltf`, `food_dinner.gltf`, `crate_{carrots,potatoes}.gltf`, `cuttingboard.gltf`, `kitchencounter_straight_A_decorated.gltf` | Đạo cụ cho nguyên liệu, suất ăn, kho nông sản và bếp nâng cấp; công thức, trạng thái chín và hiệu quả dinh dưỡng vẫn do dữ liệu lối chơi quản lý |

Va chạm của công trình trại được tính từ kích thước thật của mô hình (chuỗi hình tròn phủ theo cạnh dài), giới hạn trong 2,5 m quanh tâm để điểm tương tác bán kính 3 m vẫn tới được.

Mô hình được bố trí theo vùng chỉ là gợi ý hình ảnh; tài nguyên, va chạm, điểm thu thập và quy tắc sinh sản thuộc dữ liệu lối chơi, không suy ra từ tên mô hình.

## Mô hình bổ sung cho cốt truyện mở rộng

35 mô hình GLB trong `assets/models/island-expansion/` có thể xem trong tài nguyên
trình xem. Cần câu, tre, cây chuối, dương xỉ, lá súng, thỏ, chim, ếch,
dơi và gấu đen đã được đưa vào cảnh. Thỏ, chim, ếch và dơi chỉ là động vật
trang trí, chưa có tương tác; các mô hình còn lại là **tài nguyên ứng viên**.
Nguồn gốc, tác giả và điều kiện ghi công của từng tệp nằm trong
[ATTRIBUTION.txt](../assets/models/island-expansion/ATTRIBUTION.txt). Trình xem đã
tải đủ 186 mô hình, nhưng Babylon báo cảnh báo bộ xương không có chung gốc;
cần xác định mô hình và kiểm tra bộ xương điều khiển trước khi tích hợp hoạt ảnh vào trò chơi.

| Nhu cầu | Mô hình và giới hạn |
|---|---|
| Thú rừng và hang | `wild-boar.glb`, `black-bear.glb` là mô hình tĩnh đúng loài; `bear-running.glb` có một clip chạy. `pig-animated.glb` là heo nhà mẫu với idle/jump, **không phải heo rừng có đủ hoạt ảnh chiến đấu**. Cần bổ sung hoặc tự tạo idle, đi, tấn công và phản ứng cho thú nguy hiểm. |
| Thú hiền | `rabbit.glb` có 14 clip; `quaternius-ultimate-animated-animals/Deer.gltf` được dùng cho một con hươu trong rừng, với hoạt ảnh đi, kiếm ăn và chạy tránh người chơi. Hươu chỉ là cảnh quan phía máy khách, chưa có săn bắt hay phần thưởng; mô hình gốc khoảng 3,3 MB nên cần tiếp tục đo ngân sách tải. |
| Chim | `parrot.glb`, `sparrow.glb` là mẫu tĩnh; `bird-animated.glb` có idle/walk/jump nhưng chưa có clip bay. Dùng thử cho cảnh ven hồ/rừng, cần hoạt ảnh bay riêng. |
| Cá và câu cá | `fish.glb` có một hoạt ảnh; `clownfish.glb` có sáu, thích hợp thử cá ven biển; `fishing-rod.glb` là đạo cụ tĩnh. Vẫn cần gắn cần vào tay và làm tương tác câu cá. |
| Cây và nông trại | `bamboo.glb`, `apple-tree.glb`, `wheat.glb` bổ sung tre, cây ăn quả và **lúa mì**, không phải cây lúa nước. Cây táo khoảng 2,9 MB, cần tối ưu và duyệt phong cách trước khi dùng nhiều; cần thêm mô hình lúa nước và các giai đoạn sinh trưởng. |
| Hang và quặng | `stalactites-gems.glb` là cụm nhũ đá/khoáng vật trang trí. Hang Tây dùng hình học đá tự dựng cho cửa, tường, sàn, mái và nhũ đá, cùng quặng sắt hiện có; giữ bố cục và va chạm hai phòng. Mái tự ẩn và tường chắn camera mờ đi; nền có ánh sáng riêng và nhận ánh sáng từ đèn thám hiểm. Vẫn cần chơi thử đầy đủ với phía máy chủ thực. |

### 20 mô hình bổ sung cho cảnh quan và hệ sinh thái

Các tệp sau cùng nằm trong `assets/models/island-expansion/` và giữ nguyên
bản tải về. Mục đích là thêm lựa chọn mỹ thuật, không tự bổ sung cơ chế trò chơi.

| Nhóm | Mô hình | Ghi chú |
|---|---|---|
| Động vật có hoạt ảnh | `frog.glb`, `bat.glb`, `shark.glb`, `crab-enemy.glb` | Một con ếch đứng ven hồ dùng idle, một con dơi bay vòng trong hang dùng clip bay; cả hai chỉ là cảnh quan máy khách. Cá mập và cua vẫn là ứng viên; chưa có tương tác, tấn công hay phần thưởng cho ếch và dơi. Babylon vẫn báo cảnh báo bộ xương, cần tiếp tục kiểm tra trên thiết bị thực. |
| Động vật mẫu tĩnh | `turtle.glb`, `river-otter.glb`, `squirrel.glb`, `squirrel-monkey.glb` | Mẫu rùa, rái cá, sóc và khỉ sóc chưa có clip hoạt ảnh. |
| Rừng và bờ hồ | `banana-tree.glb`, `palm-tree.glb`, `fern.glb`, `lilypad.glb`, `pine-tree.glb`, `twisted-tree.glb`, `grass-clump.glb` | Cây chuối và dương xỉ được đặt tránh trại, mục tiêu và tài nguyên; lá súng nổi trên hồ. Chúng không có va chạm hoặc thu hoạch. Các biến thể còn lại là ứng viên; thông và cây thân uốn lần lượt khoảng 2,2 MB và 3,1 MB. |
| Thu thập và hang | `mushroom.glb`, `shelf-mushroom.glb`, `pineapple.glb`, `tree-branch.glb`, `cave-minerals.glb` | Nấm, nấm mọc trên gỗ, quả dứa, cành cây và cụm khoáng vật; dứa là quả, không phải cây trồng. Tài nguyên và khả năng thu thập phải được triển khai riêng. |

## Giới hạn và việc cần làm trước phát hành

- Trình xem tải các mô hình GLB/GLTF trong danh sách đã chọn. Các mô hình KayKit dùng chung một bản đồ kết cấu tổng hợp cho mỗi gói; Factory Kit và các kit KernelCAD có phong cách công nghiệp/đời thực hơn bộ Nature/Survival, còn Poly Pizza có nhiều tác giả, nên cần duyệt trực quan tỉ lệ, vật liệu và độ đồng bộ mỹ thuật trước khi chốt.
- Bộ mô hình hiện đã có đạo cụ cứu hộ, y tế, ghi chép, vô tuyến, cảm biến, di tích ghép module và tàu hàng/tuần tra mẫu cho các nhiệm vụ đến Cấp 30. Dù hạ cánh vẫn là lưới riêng; có thể ghép với nhân vật Kenney đang có hoạt ảnh `fall`, nhưng chưa có một bộ xương điều khiển nhảy dù hoàn chỉnh. Trạm khí tượng và di tích cũng cần ghép bố cục/va chạm trong cảnh thay vì dùng một mô hình nguyên khối.
- Tàu và bến Quaternius vẫn mang phong cách hải tặc, nhưng đã có tàu hàng, tàu máy và xuồng cứu hộ CC0 từ KernelCAD để thay thế/đối chiếu trong các cảnh nhiệm vụ. Các tàu này là lưới tĩnh, không có hoạt ảnh chạy máy hay thủy thủ tích hợp.
- `tree-log-small.glb` là mẫu tạm cho cành nhặt được, không phải cành cây đúng hình dáng. Tạo lưới riêng trong Blender nếu chơi thử cho thấy người chơi khó phân biệt.
- Chưa có LOD hoặc kết cấu KTX2/Meshopt. Các GLTF động vật có hoạt ảnh và dung lượng lớn; không tải cả bộ vào cảnh chơi. Dùng kết xuất theo bản thể cho cây, đá, cỏ và tải theo nhu cầu; đo tải lạnh, FPS và bộ nhớ trước khi phát hành.
- Trước khi phát hành, kiểm tra tỉ lệ/điểm gốc, vật liệu, bộ xương và hoạt ảnh trong Babylon.js; xác nhận giấy phép được giữ nguyên; đo tải lạnh, FPS và bộ nhớ trên cấu hình máy mục tiêu. Tối ưu bản dùng khi chạy sau khi kiểm thử, giữ tệp nguồn và giấy phép trong kho mã.
