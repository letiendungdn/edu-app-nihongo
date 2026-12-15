# Học NestJS: xây API thực tế và hiểu sâu framework

Tài liệu gồm hai phần trong một lộ trình: **Phần I** cùng làm một tính năng backend hoàn chỉnh; **Phần II** giải thích các cơ chế NestJS bằng code đang chạy trong project.

> **Mục tiêu:** Học xong bài này bạn tự làm được một tính năng backend hoàn chỉnh — cho project này hay bất kỳ project NestJS + Prisma nào:
> - Thiết kế bảng bằng Prisma, sinh và đọc migration, áp dụng an toàn lên DB đang có dữ liệu.
> - Viết module NestJS: DTO kiểm dữ liệu, service, controller, đăng ký vào app.
> - Lấy người đang đăng nhập từ token; mỗi người chỉ đọc/sửa/xóa dữ liệu của mình.
> - Trả lỗi 400/401/404/409 đúng nghĩa; phân trang có tổng số.
> - Viết test unit (giả DB) và test trên Postgres thật, cố tình làm hỏng để thấy test bắt lỗi.
> - Build lại container và gọi thử API qua nginx.
>
> **Cần biết trước:** [learn-js-ts.md](./learn-js-ts.md), [learn-web-http.md](./learn-web-http.md), [learn-sql.md](./learn-sql.md) mục đầu, [run-local.md](./run-local.md) (stack đang chạy). Phần II của tài liệu này giải thích sâu cách gateway khởi động và xử lý request.
>
> **Thời gian:** khoảng 10–14 giờ, chia 5 buổi.

## Phần I — Làm một tính năng backend từ đầu đến cuối

Tính năng làm mẫu: **"Sổ từ của tôi"** — người học tự thêm từ vựng riêng (ngoài giáo trình), lọc theo bài, xóa, ôn tập. Code thật trong repo:

| Phần | File |
|---|---|
| Bảng | `model PersonalWord` trong [packages/prisma-nihongo/schema.prisma](../packages/prisma-nihongo/schema.prisma) |
| Migration | [migrations/20261113100000_personal_word](../packages/prisma-nihongo/migrations/20261113100000_personal_word/migration.sql) |
| Module gateway | [services/api-gateway/src/personal-words](../services/api-gateway/src/personal-words) |
| Web, app Expo, app Android dùng API này | [learn-react-build-app.md](./learn-react-build-app.md), [learn-react-native-build-app.md](./learn-react-native-build-app.md), [learn-android-build-app.md](./learn-android-build-app.md) |

Đã chạy thật 13/11/2026: 6 test unit + 5 test Postgres thật qua, toàn bộ 344 test của `services` vẫn xanh, gọi API qua nginx cổng 8080 ra đúng mọi mã lỗi ở mục 8.

### Từ khóa trong bài

| Từ | Nghĩa ngắn gọn |
|---|---|
| Module | Khối của app Nest gom controller + service của một mảng (`PersonalWordsModule`). |
| Controller | Nhận request, đọc tham số, gọi service. Không chứa logic nghiệp vụ. |
| Service | Logic nghiệp vụ và truy vấn DB. Không biết HTTP. |
| DTO | Lớp mô tả dữ liệu vào, kèm luật kiểm (class-validator). |
| ORM / Prisma | Đọc/ghi DB bằng hàm TypeScript; Prisma sinh client có kiểu từ `schema.prisma`. |
| Migration | File SQL mô tả một lần đổi cấu trúc DB, chạy theo thứ tự, commit vào git. |
| Guard | Lớp quyết định request có được đi tiếp không (đã đăng nhập chưa). |
| IDOR | Lỗ hổng: đổi id trên URL là đọc/sửa được dữ liệu người khác. |
| Phong bì (envelope) | Gateway bọc mọi response: `{ success: true, data, timestamp }` hoặc `{ success: false, error: { code, message } }`. |
| Bảng thuộc service nào | Mỗi bảng chỉ một service được ghi ([ADR-0010](./adr/0010-shared-database-ownership.md)). |

### 1. Trước khi viết code: quyết định ba điều

**Dữ liệu là gì, ai sở hữu?** Mỗi từ thuộc đúng một người dùng; người khác không được thấy. → bảng có `userId`, mọi truy vấn lọc theo `userId`.

**Luật nghiệp vụ nào phải đúng tuyệt đối?** "Một người không có hai từ trùng cách đọc." Luật kiểu này đặt **trong DB** (ràng buộc UNIQUE), vì hai request tới cùng lúc đều kiểm "chưa có" rồi cùng ghi — code không chặn được.

**Service nào được ghi bảng này?** Project dùng chung một DB cho nhiều service, nhưng mỗi bảng chỉ một service được ghi ([ADR-0010](./adr/0010-shared-database-ownership.md)). Danh sách nằm trong [table-ownership.ts](../packages/nest-prisma/src/table-ownership.ts): bảng không có trong danh sách của content-service/exam-service thì thuộc **api-gateway**. Tính năng này gắn với người dùng đăng nhập, không phải nội dung giáo trình hay bài thi → để ở gateway, không phải sửa danh sách. Test `table-ownership.spec.ts` sẽ báo đỏ nếu service khác lỡ ghi vào bảng này.

### 2. Bảng: `schema.prisma`

```prisma
model User {
  // … các trường có sẵn …
  personalWords           PersonalWord[]
}

/// Sổ từ vựng cá nhân: từ người học tự thêm (ngoài từ vựng của giáo trình).
model PersonalWord {
  id        Int      @id @default(autoincrement())
  userId    Int
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  kana      String
  meaning   String
  lesson    Int
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([userId, kana])
  @@index([userId, lesson])
}
```

- `onDelete: Cascade`: xóa người dùng thì xóa luôn sổ của họ — không để lại dữ liệu mồ côi.
- `@@unique([userId, kana])`: luật "không trùng" nằm trong DB. Người khác thì được trùng với bạn.
- `@@index([userId, lesson])`: truy vấn chính là "từ của tôi, lọc theo bài" → index theo đúng thứ tự cột đó ([learn-postgres.md](./learn-postgres.md)).
- Thêm dòng `personalWords PersonalWord[]` vào `User`: Prisma bắt khai báo cả hai đầu quan hệ.

> **Bẫy gặp thật:** chạy `npx prisma format` sau khi thêm model thì Prisma căn lề lại **cả file** — diff thành 75 dòng thay vì 19, người review không thấy bạn đổi gì. Trong project có sẵn, chỉ thêm đúng phần của mình; `prisma validate` để kiểm cú pháp mà không sửa file.

### 3. Migration: sinh SQL, đọc, rồi mới áp dụng

**Sao lưu trước** — quy tắc của project trước mọi thay đổi DB:

```bash
npm run -s db:backup
```

```
Dump nihongo -> infra/backups/nihongo_20261113_143408.sql
```

**Sinh SQL** bằng cách so schema cũ với schema mới (giữ một bản schema trước khi sửa):

```bash
cd packages/prisma-nihongo
cp schema.prisma /tmp/schema.before.prisma        # làm TRƯỚC khi sửa schema
# … sửa schema.prisma …
npx prisma migrate diff --from-schema-datamodel /tmp/schema.before.prisma \
  --to-schema-datamodel schema.prisma --script
```

Kết quả (đã lưu thành [migration.sql](../packages/prisma-nihongo/migrations/20261113100000_personal_word/migration.sql)):

```sql
CREATE TABLE "PersonalWord" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "kana" TEXT NOT NULL,
    …
    CONSTRAINT "PersonalWord_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PersonalWord_userId_lesson_idx" ON "PersonalWord"("userId", "lesson");
CREATE UNIQUE INDEX "PersonalWord_userId_kana_key" ON "PersonalWord"("userId", "kana");
ALTER TABLE "PersonalWord" ADD CONSTRAINT "PersonalWord_userId_fkey" FOREIGN KEY ("userId")
  REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```

**Đọc SQL trước khi áp dụng.** Ở đây chỉ có `CREATE` — an toàn. Thấy `DROP COLUMN`, `DROP TABLE`, hay "đổi tên" thành xóa-rồi-thêm là phải dừng lại: đó là mất dữ liệu.

Vì sao không dùng `prisma migrate dev`? Trên DB đã có dữ liệu, `migrate dev` thấy lịch sử lệch (ai đó sửa tay, migration cũ được gộp…) sẽ **đề nghị xóa sạch DB**. Lệnh đó chỉ dùng cho DB của riêng bạn, trống. Với DB chung: sinh SQL bằng `migrate diff`, đặt vào thư mục `migrations/<thời gian>_<tên>/migration.sql`, áp dụng bằng `migrate deploy` — lệnh này chỉ chạy migration chưa chạy, không bao giờ xóa dữ liệu.

**Áp dụng:**

```bash
# DATABASE_URL nằm trong services/.env — nạp vào môi trường của lệnh, không in ra màn hình
(set -a; . services/.env; set +a; npm run migrate:deploy -w @edu/prisma-nihongo)
npm run prisma:generate
```

```
The following migration(s) have been applied:
  └─ 20261113100000_personal_word/
All migrations have been successfully applied.
✔ Generated Prisma Client (v6.19.3)
```

Kiểm bảng thật: `docker exec edu-postgres-nihongo psql -U nihongo -d nihongo -c '\d "PersonalWord"'` — thấy đủ cột, hai index và khóa ngoại.

### 4. DTO: kiểm dữ liệu vào

Gateway bật `ValidationPipe` toàn cục với `whitelist` + `forbidNonWhitelisted` (phần II, mục 7): trường không khai báo trong DTO bị **từ chối** (400), không lọt vào service.

[dto/personal-word.dto.ts](../services/api-gateway/src/personal-words/dto/personal-word.dto.ts):

```ts
const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class CreatePersonalWordDto {
  @ApiProperty({ example: "たべます" })
  @Transform(trim)
  @IsString({ message: "Nhập cách đọc" })
  @IsNotEmpty({ message: "Nhập cách đọc" })
  @Matches(/^[぀-ヿ]+$/, { message: "Chỉ dùng hiragana hoặc katakana" })
  kana: string;

  @ApiProperty({ example: "ăn" })
  @Transform(trim)
  @IsString({ message: "Nhập nghĩa" })
  @IsNotEmpty({ message: "Nhập nghĩa" })
  @MaxLength(100, { message: "Nghĩa tối đa 100 ký tự" })
  meaning: string;

  @ApiProperty({ example: 6, minimum: 1, maximum: 50 })
  @Type(() => Number) // "6" từ form → 6
  @IsInt({ message: "Bài phải là số nguyên" })
  @Min(1, { message: "Bài từ 1 tới 50" })
  @Max(50, { message: "Bài từ 1 tới 50" })
  lesson: number;
}

export class UpdatePersonalWordDto extends PartialType(CreatePersonalWordDto) {}

export class ListPersonalWordsDto extends PaginationDto {   // page, limit (tối đa 200) dùng chung
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  lesson?: number;
}
```

- `@Type(() => Number)`: query string và form luôn là chuỗi; đổi sang số trước khi kiểm.
- `@Transform(trim)`: `"  ăn "` thành `"ăn"` trước khi kiểm rỗng.
- Mọi luật đều có `message` tiếng Việt. Thiếu `message` thì người dùng thấy `meaning must be a string` — đã gặp khi gọi thử lần đầu.
- `PartialType` (của `@nestjs/swagger`) tạo DTO sửa: mọi trường không bắt buộc nhưng giữ nguyên luật.
- `PaginationDto` có sẵn trong `@app/contracts` — dùng lại thay vì tự viết `page`/`limit`.

### 5. Service: logic và chống đọc trộm

[personal-words.service.ts](../services/api-gateway/src/personal-words/personal-words.service.ts):

```ts
const publicFields = { id: true, kana: true, meaning: true, lesson: true } as const;

@Injectable()
export class PersonalWordsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: number, q: ListPersonalWordsDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 50;
    const where = { userId, ...(q.lesson ? { lesson: q.lesson } : {}) };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.personalWord.findMany({ where, select: publicFields, orderBy: { id: "asc" },
        skip: (page - 1) * limit, take: limit }),
      this.prisma.personalWord.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  async get(userId: number, id: number) {
    const word = await this.prisma.personalWord.findFirst({ where: { id, userId }, select: publicFields });
    if (!word) throw new NotFoundException("Không tìm thấy từ");
    return word;
  }

  async remove(userId: number, id: number) {
    const { count } = await this.prisma.personalWord.deleteMany({ where: { id, userId } });
    if (count === 0) throw new NotFoundException("Không tìm thấy từ");
    return { ok: true as const };
  }

  private mapUniqueError(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return new ConflictException("Từ này đã có trong sổ");
    }
    return e;
  }
}
```

Bốn quy tắc dùng cho **mọi** API có dữ liệu riêng của từng người:

1. **Lọc theo chủ sở hữu ở mọi truy vấn** — `where: { id, userId }`, với `userId` lấy từ **token**. Thiếu là lỗi IDOR, lỗi API phổ biến nhất ([learn-security-backend.md](./learn-security-backend.md) mục 2).
2. **Không phải của mình → 404**, không phải 403 (403 tiết lộ "bản ghi số 5 có tồn tại").
3. **Chỉ trả cột cần** (`select`) — không lộ `userId`, thời gian, hay cột nhạy cảm thêm sau này.
4. **Để DB giữ luật, dịch lỗi DB thành lỗi HTTP**: vi phạm UNIQUE là mã Prisma `P2002` → 409. Lỗi khác ném nguyên để thành 500 và vào log/Sentry — không giấu mọi lỗi thành 409.

Thêm: `deleteMany({ where: { id, userId } })` là **một câu SQL** — không có khe giữa "kiểm của ai" và "xóa". `update` kiểm `Object.keys(dto).length === 0` → 400 "Cần ít nhất một trường để sửa". Danh sách trả `{ data, total, page, limit }` — đúng dạng các API danh sách khác của gateway (`/api/vocabularies`), client dùng chung cách đọc.

### 6. Controller và đăng ký module

[personal-words.controller.ts](../services/api-gateway/src/personal-words/personal-words.controller.ts):

```ts
@ApiTags("personal-words")
@ApiBearerAuth()
@Controller("api/personal-words")
export class PersonalWordsController {
  constructor(private readonly words: PersonalWordsService) {}

  @Get()
  list(@CurrentUser() user: AuthUserPayload, @Query() query: ListPersonalWordsDto) {
    return this.words.list(user.id, query);
  }

  @Get(":id")
  get(@CurrentUser() user: AuthUserPayload, @Param("id", ParseIntPipe) id: number) {
    return this.words.get(user.id, id);
  }

  @Post()
  create(@CurrentUser() user: AuthUserPayload, @Body() dto: CreatePersonalWordDto) {
    return this.words.create(user.id, dto);
  }
  // Patch(":id"), Delete(":id") tương tự
}
```

- **Không có `@UseGuards` nào**: gateway đăng ký `JwtAuthGuard` toàn cục, mọi route đều cần đăng nhập trừ khi ghi `@Public()`. Mặc định đóng — quên gắn guard thì route bị khóa, không bị mở.
- `@CurrentUser()` (từ `@app/common`) lấy người đăng nhập mà guard đã gắn vào request.
- `ParseIntPipe`: `/api/personal-words/abc` → 400 trước khi tới service.
- Không tự bọc `{ success, data }`: `ResponseInterceptor` toàn cục làm việc đó; lỗi do `AllExceptionsFilter` định dạng.

[personal-words.module.ts](../services/api-gateway/src/personal-words/personal-words.module.ts) khai báo controller + service, import `PrismaModule`. Rồi thêm `PersonalWordsModule` vào `imports` của [app.module.ts](../services/api-gateway/src/app.module.ts) — quên bước này thì mọi route của module trả 404 `Cannot GET /api/personal-words`.

### 7. Test

#### 7.1. Unit test: giả Prisma, kiểm logic

[personal-words.service.spec.ts](../services/api-gateway/src/personal-words/personal-words.service.spec.ts):

```ts
const prisma = {
  personalWord: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), deleteMany: jest.fn() },
};

beforeEach(async () => {
  jest.resetAllMocks();
  const moduleRef = await Test.createTestingModule({
    providers: [PersonalWordsService, { provide: PrismaService, useValue: prisma }],
  }).compile();
  service = moduleRef.get(PersonalWordsService);
});

it("get: luôn lọc theo cả id và userId (chống đọc trộm)", async () => {
  prisma.personalWord.findFirst.mockResolvedValue({ id: 5, kana: "わたし", meaning: "tôi", lesson: 1 });
  await service.get(7, 5);
  expect(prisma.personalWord.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: 5, userId: 7 } }),
  );
});
```

Sáu test: lọc theo chủ, 404, P2002 → 409, lỗi khác ném nguyên, body sửa rỗng → 400 không gọi DB, xóa không trúng → 404.

```bash
cd services && npx jest api-gateway/src/personal-words
```

```
Tests:       6 passed, 6 total
```

#### 7.2. Test trên Postgres thật

Có những điều chỉ DB thật kiểm được: ràng buộc UNIQUE, cascade, hai request đồng thời. Project có sẵn bộ test DB (`*.db-spec.ts`, cấu hình [test/jest-db.json](../services/test/jest-db.json)) chạy trên một **DB riêng** (`nihongo_fix_test`) để `TRUNCATE` không chạm dữ liệu thật.

[personal-words.db-spec.ts](../services/api-gateway/src/personal-words/personal-words.db-spec.ts):

```ts
it("hai request thêm CÙNG LÚC cùng một từ → đúng một cái thành công (DB chặn, không phải code)", async () => {
  const an = await createUser(prisma);
  const results = await Promise.allSettled(
    Array.from({ length: 5 }, () => service.create(an.id, { kana: "ねこ", meaning: "mèo", lesson: 2 })),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(await prisma.personalWord.count({ where: { userId: an.id } })).toBe(1);
});
```

Các test khác: lọc + phân trang + không lộ `userId`; trùng trong sổ mình → 409 nhưng người khác được; IDOR (B không đọc/sửa/xóa được từ của A, từ của A còn nguyên); xóa người dùng → sổ bị xóa theo.

```bash
docker exec edu-postgres-nihongo psql -U nihongo -d postgres -c "CREATE DATABASE nihongo_fix_test"   # lần đầu
# TEST_DATABASE_URL = DATABASE_URL của bạn, đổi tên DB thành nihongo_fix_test
DATABASE_URL="$TEST_DATABASE_URL" npm run migrate:deploy -w @edu/prisma-nihongo
cd services && TEST_DATABASE_URL="…/nihongo_fix_test" npm run test:db -- api-gateway/src/personal-words
```

```
Tests:       5 passed, 5 total
```

#### 7.3. Làm hỏng có chủ đích

Trong `get()`, đổi `where: { id, userId }` thành `where: { id }`. Chạy lại cả hai bộ:

```
● PersonalWordsService › get: luôn lọc theo cả id và userId (chống đọc trộm)
    Expected: ObjectContaining {"where": {"id": 5, "userId": 7}}
    Received: {"select": {…}, "where": {"id": 5}}
Tests:       1 failed, 5 passed, 6 total

● Sổ từ vựng cá nhân (Postgres thật) › người khác không đọc, không sửa, không xóa được (IDOR)
    Received promise resolved instead of rejected
Tests:       1 failed, 4 passed, 5 total
```

Test DB nói đúng hậu quả: lời gọi của người B **thành công** thay vì bị từ chối — B đọc được từ của A. Sửa lại như cũ (file đã commit thì `git checkout -- services/api-gateway/src/personal-words/personal-words.service.ts`; chưa commit thì `git checkout` không cứu được — sao chép file ra chỗ khác trước khi thử làm hỏng).

#### 7.4. Không làm hỏng chỗ khác

```bash
cd services && npx jest
```

```
Test Suites: 58 passed, 58 total
Tests:       344 passed, 344 total
```

Bộ này gồm cả `table-ownership.spec.ts` (ADR-0010) — xác nhận không service nào ghi trái phép vào bảng mới.

### 8. Chạy thật và gọi qua nginx

```bash
docker compose build api-gateway && docker compose up -d api-gateway
curl -s localhost:8080/health      # gateway: /health, KHÔNG phải /api/health
```

Lấy token để gọi thử: `POST /api/auth/login` trả `{ success, data: { access_token, user } }` — trường là `access_token` (gạch dưới). Kết quả thật:

| Gọi | Kết quả |
|---|---|
| `GET /api/personal-words` không token | `401 {"success":false,"error":{"code":"UNAUTHORIZED",…}}` |
| `POST` `{"kana":"たべます","meaning":"ăn","lesson":"6"}` | `{"success":true,"data":{"id":1,"kana":"たべます","meaning":"ăn","lesson":6}}` |
| `POST` cùng `kana` lần 2 | `409 CONFLICT "Từ này đã có trong sổ"` |
| `POST` `{"kana":"abc","lesson":99}` | `400 BAD_REQUEST "Chỉ dùng hiragana hoặc katakana, …, Nhập nghĩa, …, Bài từ 1 tới 50"` |
| `POST` có thêm `"userId":5` | `400 "property userId should not exist"` (whitelist chặn mass assignment) |
| `GET ?lesson=6` | `{"data":{"data":[…],"total":1,"page":1,"limit":50}}` |
| `GET ?limit=500` | `400 "limit must not be greater than 200"` |
| `PATCH /1` body `{}` | `400 "Cần ít nhất một trường để sửa"` |
| `GET /abc` | `400 "Validation failed (numeric string is expected)"` |
| Người B `GET /1` hoặc `DELETE /1` | `404 NOT_FOUND "Không tìm thấy từ"` |

> **Ba bẫy gặp thật khi gọi thử:**
> - `POST /api/auth/register` kèm trường `name` → `400 "property name should not exist"`: whitelist áp dụng cho mọi route, kể cả đăng ký.
> - Đăng ký vài lần liền → `"Too many requests"`, đợi một phút **vẫn** bị chặn: route đăng ký có `@RateLimit(3, 3600)` — **3 lần mỗi giờ** mỗi IP (lưu trong Redis), ngoài giới hạn 5 lần/phút. Muốn có tài khoản thử, tạo thẳng trong DB với mật khẩu băm bcrypt rồi đăng nhập (route đăng nhập cho 10 lần/phút). Xóa tài khoản thử khi xong — sổ từ của nó tự xóa theo nhờ cascade.
> - Script dùng `sed` lấy token: khi đăng ký lỗi, `sed` không khớp và "token" thành nguyên câu báo lỗi — mọi lệnh sau đều 401. Đọc JSON bằng `python3 -c 'import json…'` hoặc `jq` và kiểm `success`.

Trang Swagger `http://localhost:3000/api/docs` có nhóm `personal-words` để bấm thử.

### 9. Danh sách kiểm cho tính năng backend tiếp theo

1. Trả lời ba câu ở mục 1: dữ liệu của ai, luật nào để DB giữ, bảng thuộc service nào.
2. Thêm model + quan hệ hai đầu; **không** `prisma format` cả file của project có sẵn.
3. `db:backup` → `migrate diff` → đọc SQL → `migrate deploy` → `prisma:generate`.
4. DTO: mọi luật có `message`; `@Type` cho số từ query/form; dùng lại `PaginationDto`.
5. Service: `where` có `userId` ở **mọi** câu; `select` cột công khai; `P2002` → 409; không phải của mình → 404.
6. Controller mỏng, lấy người dùng bằng `@CurrentUser()`; thêm module vào `app.module.ts`.
7. Test unit cho từng nhánh lỗi; `db-spec` cho UNIQUE, cascade, IDOR, đồng thời; làm hỏng thử.
8. `npx jest` toàn bộ `services` (gồm test ADR-0010).
9. Build container, gọi thử qua nginx từng dòng bảng ở mục 8.
10. Client (web, mobile) đọc đúng phong bì `{ success, data }` và `error.message`.

### 10. Khi bạn tự tạo project NestJS mới

Bài này làm trong project có sẵn (NestJS 11, Prisma 6). Khi bắt đầu project của riêng bạn bằng phiên bản mới nhất, mình đã thử dựng một project trống ngày 13/11/2026 và gặp những khác biệt sau — biết trước đỡ mất buổi:

| Bạn sẽ gặp | Vì sao / làm gì |
|---|---|
| `npm error Cannot read properties of null (reading 'edgesOut')` khi cài | Lỗi của npm 10 (đi kèm Node 22) khi dò peer dependency quanh Vitest. Dùng `npx npm@11 install` hoặc nâng npm. |
| NestJS 12: `Cannot find module './app.module'` | Nest 12 chỉ còn ESM: import tương đối phải có đuôi `.js`. |
| NestJS 12: `jest is not defined` | Template mới dùng Vitest (`vi.fn()`). |
| NestJS 12 kiểm dữ liệu bằng zod có sẵn | `app.useGlobalPipes(new StandardSchemaValidationPipe())` + `@Body({ schema })`. class-validator vẫn dùng được. |
| `npx prisma` chạy bản `8.0.0-rc` | Tag `latest` trên npm đang trỏ bản thử nghiệm; cài `prisma@7` vào project rồi mới gọi. |
| Prisma 7 không tự `generate` sau `migrate dev` | Chạy `npx prisma generate` sau mỗi lần đổi schema. |
| Prisma 7 cần driver adapter | `new PrismaClient({ adapter: new PrismaPg({ connectionString }) })`; URL DB đặt trong `prisma.config.ts`. |
| `prisma init` / template Nest tạo `AGENTS.md`, `.claude/`, `.agents/`… | Gợi ý cho trợ lý AI và quảng cáo dịch vụ đo đạc; xóa nếu không dùng. |
| Image Docker production vẫn chứa Prisma CLI + TypeScript (hơn 700 MB) | `@prisma/client` khai báo chúng là peer **tùy chọn** (lockfile ghi `devOptional`); `npm prune --omit=dev` không gỡ. Cài riêng cho runtime bằng `npm ci --omit=dev --omit=optional` → image còn khoảng 420 MB. |
| Semgrep CI: `dockerfile.security.missing-user` | Stage nào có `CMD` cũng cần `USER node`, kể cả stage chạy migration. |
| `docker compose logs` báo thiếu biến | `${VAR:?}` được kiểm ở **mọi** lệnh compose; đặt biến trong `.env` cạnh `compose.yaml`. |

Dockerfile nhiều stage và compose có service migrate: [learn-docker.md](./learn-docker.md) mục 4–7 (Dockerfile thật của gateway).

### Lỗi hay gặp

| Triệu chứng | Nguyên nhân | Cách sửa |
|---|---|---|
| `migrate deploy`: `Environment variable not found: DATABASE_URL` | Chạy ở workspace không có `.env` | `(set -a; . services/.env; set +a; npm run migrate:deploy -w @edu/prisma-nihongo)` |
| `services/.env: command not found: …` khi nạp `.env` | Có giá trị chứa khoảng trắng không bọc ngoặc kép | Vô hại cho `DATABASE_URL`; bọc ngoặc kép giá trị đó nếu muốn hết cảnh báo |
| `migrate dev` đề nghị reset DB | Lịch sử migration lệch với DB | Không đồng ý. Dùng `migrate diff` + `migrate deploy` |
| `Cannot GET /api/personal-words` (404) | Quên thêm module vào `app.module.ts`, hoặc container chưa build lại | Thêm vào `imports`; `docker compose build api-gateway` |
| `property X should not exist` | Gửi trường không có trong DTO | Bỏ trường đó (đúng như thiết kế) |
| Thông báo lỗi tiếng Anh `meaning must be a string` | Decorator thiếu `message` | Thêm `{ message: "…" }` cho mọi decorator |
| Trùng trả 500 thay vì 409 | Không bắt `P2002` | `mapUniqueError` |
| `Too many requests` khi đăng ký tài khoản thử | `@RateLimit(3, 3600)` | Tạo user trong DB, dùng `login` |
| Test DB: `Đặt TEST_DATABASE_URL…` | Chưa có DB test | Tạo `nihongo_fix_test`, `migrate deploy` vào đó |
| CI đỏ ở `table-ownership.spec.ts` | Service khác ghi vào bảng không thuộc mình | Gọi service chủ qua gRPC, hoặc chuyển chủ bảng (sửa ADR) |

### Tự kiểm tra

1. Vì sao `userId` phải lấy từ token chứ không từ body?
<details><summary>Đáp án</summary>Body do client gửi, ai cũng sửa được. Token do server ký. Lấy từ body là ai cũng ghi dữ liệu dưới tên người khác — và whitelist cũng chặn luôn trường `userId` lạ.</details>

2. Đã có `findFirst` kiểm "đã có chưa" trong code, sao vẫn cần `@@unique`?
<details><summary>Đáp án</summary>Hai request đồng thời đều kiểm thấy "chưa có" rồi cùng ghi. Test db-spec chứng minh: 5 request cùng lúc chỉ 1 thành công nhờ UNIQUE.</details>

3. `migrate dev` và `migrate deploy` khác nhau thế nào?
<details><summary>Đáp án</summary>`migrate dev` sinh migration và có thể đề nghị xóa DB khi lịch sử lệch — chỉ cho DB riêng, trống. `migrate deploy` chỉ chạy migration chưa chạy, không xóa dữ liệu — cho DB chung, CI, production.</details>

4. Người B gọi `GET /api/personal-words/1` của A. 403 hay 404?
<details><summary>Đáp án</summary>404 — không tiết lộ bản ghi tồn tại.</details>

5. Vì sao controller không có `@UseGuards(JwtAuthGuard)` mà vẫn cần đăng nhập?
<details><summary>Đáp án</summary>Guard được đăng ký toàn cục (`APP_GUARD`); route công khai phải ghi `@Public()`. Mặc định đóng.</details>

6. Vì sao test DB chạy trên `nihongo_fix_test` chứ không phải `nihongo`?
<details><summary>Đáp án</summary>Test xóa sạch bảng trước mỗi test. Chạy trên DB thật là mất dữ liệu. Project từng có sự cố script ghi nhầm DB chính ([learn-incident-postmortem.md](./learn-incident-postmortem.md) mục 5).</details>

### Bài tập

1. **Tìm kiếm:** thêm `?q=` lọc theo `kana` hoặc `meaning` chứa chuỗi (`contains`, `mode: "insensitive"`). Tự kiểm: db-spec tìm `ăn` ra `たべます`.
2. **Gắn với từ giáo trình:** thêm cột tùy chọn `vocabularyId` (khóa ngoại tới `Vocabulary`, `onDelete: SetNull`) để lưu một từ có sẵn vào sổ. Đọc SQL migration sinh ra, giải thích vì sao an toàn với dữ liệu cũ.
3. **Nhập hàng loạt:** `POST /api/personal-words/import` nhận 1–100 từ, ghi bằng `prisma.$transaction` — một từ trùng thì không ghi từ nào. Tự kiểm: db-spec gửi 3 từ có 1 trùng → 409, `count()` không đổi.
4. **Giới hạn số từ:** mỗi người tối đa 2.000 từ; vượt → 403 với thông báo rõ. Viết test cho biên 1.999/2.000/2.001.
5. **Tính năng của bạn:** "Ghi chú cho mỗi bài học" (một ghi chú/người/bài). Đi đủ 10 bước ở mục 9.

### Luyện phỏng vấn

Câu hỏi NestJS, Postgres, Prisma: [interview-nestjs-mqtt-db.md](./interview-nestjs-mqtt-db.md). Bảo mật API (IDOR, mass assignment, rate limit): [interview-backend-security.md](./interview-backend-security.md).

## Phần II — NestJS qua code của project

Phần này đi sâu vào lifecycle, DI, pipeline và các mẫu nâng cao của gateway. Nên đọc sau Phần I; nếu cần tra cứu một khái niệm cụ thể, có thể nhảy thẳng tới mục tương ứng.

Mỗi mục giải thích Nest làm gì, trích code thật trong repo và nêu các bẫy thường gặp. Thứ tự pipeline ở mục 4 được đo bằng một app Nest 11 nhỏ chạy thật, cùng phiên bản với project.

Mục lục phần II:

1. [Bản đồ: NestJS nằm ở đâu trong repo](#1-bản-đồ-nestjs-nằm-ở-đâu-trong-repo)
2. [Khởi động app: `main.ts` từng dòng](#2-khởi-động-app-maints-từng-dòng)
3. [Module và Dependency Injection](#3-module-và-dependency-injection)
4. [Pipeline của một request (đã đo)](#4-pipeline-của-một-request-đã-đo)
5. [Guard: xác thực, phân quyền, chặn spam](#5-guard-xác-thực-phân-quyền-chặn-spam)
6. [Custom decorator và metadata](#6-custom-decorator-và-metadata)
7. [Pipe và DTO: kiểm dữ liệu vào](#7-pipe-và-dto-kiểm-dữ-liệu-vào)
8. [Interceptor: bọc response, đo, ghi audit](#8-interceptor-bọc-response-đo-ghi-audit)
9. [Exception filter: một định dạng lỗi cho cả API](#9-exception-filter-một-định-dạng-lỗi-cho-cả-api)
10. [Middleware](#10-middleware)
11. [Vòng đời: init và tắt gọn](#11-vòng-đời-init-và-tắt-gọn)
12. [Microservice gRPC: gateway gọi content/exam](#12-microservice-grpc-gateway-gọi-contentexam)
13. [CQRS trong exam-service](#13-cqrs-trong-exam-service)
14. [Việc chạy nền: `@Cron` nhiều pod và BullMQ](#14-việc-chạy-nền-cron-nhiều-pod-và-bullmq)
15. [WebSocket gateway (signaling-service)](#15-websocket-gateway-signaling-service)
16. [Config](#16-config)
17. [Test](#17-test)
18. [Bảng bẫy hay gặp](#18-bảng-bẫy-hay-gặp)
19. [Bài tập](#19-bài-tập)
20. [Tự kiểm tra](#20-tự-kiểm-tra)


---

### 1. Bản đồ: NestJS nằm ở đâu trong repo

```
services/                     ← một Nest monorepo (nest-cli.json "monorepo": true)
  api-gateway/                ← HTTP (Express). Cửa duy nhất cho web/mobile.
  content-service/            ← gRPC microservice: bài học, từ vựng, kanji…
  exam-service/               ← gRPC microservice: đề thi thử, tiến độ; dùng CQRS + Kafka
  payment-service/            ← Stripe, booking, payout
  signaling-service/          ← WebSocket (socket.io) cho gọi video/presence
packages/
  nest-common/   → @app/common     guard, decorator, interceptor, filter, Redis, mail, gRPC client
  nest-prisma/   → @app/prisma     PrismaService, SRS, claimCronRun
  nest-contracts/→ @app/contracts  DTO dùng chung, tên pattern, file .proto
```

Có ba kiểu app Nest, khởi động khác nhau:

| Kiểu | Tạo bằng | Ví dụ | Nhận request qua |
|---|---|---|---|
| HTTP | `NestFactory.create(AppModule)` | api-gateway | `@Controller` + `@Get/@Post` |
| Microservice | `NestFactory.createMicroservice(Module, { transport: GRPC })` | content-service, exam-service | `@GrpcMethod` |
| WebSocket | `@WebSocketGateway` bên trong app HTTP | signaling-service | `@SubscribeMessage` |

Alias `@app/common`, `@app/prisma`, `@app/contracts` khai báo trong `paths` của tsconfig và trong `moduleNameMapper` của Jest ([services/test/jest-e2e.json](../services/test/jest-e2e.json)). Thêm package mới mà quên một trong hai chỗ thì build chạy nhưng test lỗi "Cannot find module", hoặc ngược lại.

---

### 2. Khởi động app: `main.ts` từng dòng

File: [services/api-gateway/src/main.ts](../services/api-gateway/src/main.ts)

```ts
import "./instrument";   // Sentry
import "./tracing";      // OpenTelemetry
```

Hai import này **phải đứng đầu**. OpenTelemetry tự đo bằng cách vá (monkey-patch) `http`, `express`, `pg`… lúc chúng được `require`. Import sau Nest thì module đã nạp xong, không vá được nữa, trace sẽ trống.

```ts
const startupWatchdog = setTimeout(() => process.exit(1), STARTUP_TIMEOUT_MS);
```

Nest khởi tạo module **tuần tự** và chờ từng `onModuleInit`. Nếu Postgres hoặc Kafka chưa lên, `onModuleInit` có thể treo mãi: tiến trình không chết, cổng 3000 không mở, nginx trả 502. Watchdog buộc thoát để Docker/K8s khởi động lại. Khi `listen` xong thì `clearTimeout`.

```ts
const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  bufferLogs: true,   // giữ log lúc khởi động, đợi useLogger(Pino) rồi mới in
  rawBody: true,      // giữ body gốc (Buffer): cần để kiểm chữ ký webhook Stripe/LiveKit
});
```

`NestFactory.create` là lúc Nest **quét module, dựng cây DI và gọi `onModuleInit`**. Các provider `APP_GUARD`/`APP_INTERCEPTOR` được đăng ký ngay ở bước này.

```ts
app.set("trust proxy", 1);
```

Gateway đứng sau nginx. Không có dòng này thì `req.ip` của **mọi** người dùng là IP của nginx, và giới hạn 120 request/phút theo IP thành giới hạn chung cho cả hệ thống. Giá trị `1` nghĩa là chỉ tin một lớp proxy, nên client không giả IP được bằng cách tự gửi `X-Forwarded-For`.

```ts
app.use(bodyLimitMiddleware);                          // chặn sớm theo Content-Length
app.useBodyParser("json", { limit: "8mb" });
app.useBodyParser("json", { type: "application/webhook+json" });
app.enableShutdownHooks();                             // nghe SIGTERM → gọi onModuleDestroy…
app.useLogger(app.get(PinoLogger));
app.use(cookieParser());
app.use(helmet({ … }));
app.enableCors({ origin: (origin, cb) => … });
```

Mọi `app.use(...)` là **middleware Express**: chạy trước toàn bộ thế giới Nest (guard, pipe…), theo đúng thứ tự gọi `use`.

```ts
app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
app.useGlobalInterceptors(new ResponseInterceptor(app.get(Reflector)));
app.useGlobalFilters(new AllExceptionsFilter());
```

Ba dòng này đăng ký global **bằng instance tự `new`**, nằm **ngoài** DI. Vì vậy phải tự truyền `Reflector` vào. Muốn class global được inject dependency thì đăng ký bằng `APP_*` trong module (mục 3.5).

Microservice khởi động gọn hơn ([content-service/src/main.ts](../services/content-service/src/main.ts)):

```ts
const app = await NestFactory.createMicroservice<MicroserviceOptions>(ContentModule, {
  transport: Transport.GRPC,
  options: { package: GRPC_PACKAGES.content, protoPath: CONTENT_PROTO_PATH, url: `${host}:${port}` },
});
app.enableShutdownHooks();
await app.listen();
```

Microservice không có HTTP. Nó không có Express middleware, CORS hay helmet, và cũng **không có ValidationPipe global**. Dữ liệu chỉ được kiểm ở gateway (mục 7.4).

---

### 3. Module và Dependency Injection

#### 3.1 DI hoạt động thế nào

```ts
@Injectable()
export class PushScheduler {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}
}
```

Khi biên dịch với `emitDecoratorMetadata`, TypeScript ghi kiểu của tham số constructor (`[PrismaService, PushService]`) vào metadata `design:paramtypes`. Nest đọc metadata đó, tìm provider có **token** trùng (ở đây token chính là class), tạo nếu chưa có, rồi truyền vào. Mặc định mỗi provider là **singleton** trong cả app.

**Bẫy `import type`:** metadata chỉ ghi được giá trị tồn tại lúc chạy. Viết `import type { PushService }` thì TypeScript xóa import, metadata thành `Object` và Nest báo *"can't resolve dependencies… at index [1]"*. Kiểu dùng làm token inject phải import thường.

Ngược lại, [sliding-window.guard.ts](../packages/nest-common/src/rate-limit/sliding-window.guard.ts) dùng `import type Redis` mà vẫn chạy. Lý do là nó inject bằng **token chuỗi**, không dựa vào kiểu:

```ts
@Inject(REDIS_CLIENT) private readonly redis: Redis,
```

#### 3.2 Bốn cách khai báo provider (đều có trong repo)

| Cách | Ví dụ thật | Dùng khi |
|---|---|---|
| Class | `providers: [AuthService]` | Trường hợp thường |
| `useFactory` + `inject` | `REDIS_CLIENT` trong [redis.module.ts](../packages/nest-common/src/redis/redis.module.ts) | Tạo object của thư viện ngoài (ioredis), cần config |
| `useClass` | `{ provide: AuditService, useClass: NoopAuditService }` trong [app.module.ts](../services/api-gateway/src/app.module.ts) | Thay bản cài đặt theo điều kiện |
| `useExisting` | `{ provide: "CONTENT_SERVICE", useExisting: ContentGrpcClient }` trong [microservices.module.ts](../services/api-gateway/src/microservices/microservices.module.ts) | Đặt thêm một tên (alias) cho provider đã có |

```ts
// redis.module.ts
@Global()
@Module({
  imports: [ConfigModule],
  providers: [{
    provide: REDIS_CLIENT,                         // token là chuỗi
    inject: [ConfigService],                       // dependency của factory
    useFactory: (config: ConfigService) => new Redis(config.get('redis.url') ?? …),
  }],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
```

`useExisting` khác `useClass`. `useExisting` trỏ về **cùng instance**, còn `useClass` tạo instance mới. Controller inject `"CONTENT_SERVICE"` và nhận đúng `ContentGrpcClient` singleton, không phát sinh client thứ hai.

#### 3.3 `exports`, `imports` và `@Global`

Provider chỉ thấy được trong module của nó. Module khác muốn dùng thì cần đủ hai điều: module chủ **export** provider, và module dùng **import** module chủ (import module, không import service).

`@Global()` bỏ bước import: export của module global dùng được ở mọi nơi. Repo dùng cho những thứ hạ tầng ai cũng cần: `PrismaModule`, `RedisModule`, `MicroservicesModule`. Đừng lạm dụng, vì global khiến khó nhìn ra module nào phụ thuộc vào cái gì.

#### 3.4 Dynamic module: `forRoot`, `forRootAsync`, `registerAsync`

Module cần cấu hình thì có hàm static trả về module đã cấu hình:

```ts
ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),   // cấu hình tĩnh
ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
BullModule.forRootAsync({                                           // cấu hình cần provider khác
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({ connection: { url: config.get('redis.url') } }),
}),
```

Quy ước đặt tên: `forRoot` cấu hình một lần ở root module, `forFeature` đăng ký thêm ở module con (`MongooseModule.forFeature` trong [audit.module.ts](../packages/nest-common/src/audit/audit.module.ts)), `register` dùng cho mỗi lần import có thể khác nhau. Bản `…Async` dùng khi giá trị cấu hình phải lấy từ một provider (thường là `ConfigService`).

#### 3.5 Module theo điều kiện: bật/tắt MongoDB

[app.module.ts](../services/api-gateway/src/app.module.ts) bật audit log khi có MongoDB và tắt êm khi không có:

```ts
imports: [
  ...(mongoEnabled ? [MongooseModule.forRootAsync({…})] : []),
  ...(mongoEnabled ? [AuditModule] : []),
],
providers: [
  ...(mongoEnabled ? [] : [{ provide: AuditService, useClass: NoopAuditService }]),
  { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },   // luôn có
],
```

`AuditInterceptor` luôn cần một `AuditService`. Khi tắt Mongo, `NoopAuditService` đứng vào đúng token đó. Interceptor không cần biết gì, và không có `if (mongoEnabled)` rải khắp code. Đây là Null Object pattern làm bằng DI.

Có hai cách đăng ký global, và chúng khác nhau quan trọng:

| | `app.useGlobalInterceptors(new X())` | `{ provide: APP_INTERCEPTOR, useClass: X }` |
|---|---|---|
| Ai tạo instance | Bạn tự `new` | Nest DI |
| Inject dependency | Không, phải tự truyền | Có (`AuditInterceptor` nhận `AuditService`) |
| Có trong `Test.createTestingModule({ imports: [AppModule] })` | **Không**, test phải tự gọi lại | Có, tự theo AppModule |

#### 3.6 Phụ thuộc vòng: `forwardRef`

Ví dụ thật: [email-broadcast.processor.ts](../services/api-gateway/src/email-template/email-broadcast.processor.ts) inject `EmailTemplateService`, còn `EmailTemplateService` đẩy job vào queue mà processor xử lý. Hai bên cần nhau nên phải dùng:

```ts
@Inject(forwardRef(() => EmailTemplateService))
private readonly emailTemplateService: EmailTemplateService,
```

`forwardRef` hoãn việc đọc class đến khi cả hai đã được định nghĩa. Nó là thuốc giảm đau, không chữa bệnh. Vòng phụ thuộc thường là dấu hiệu nên tách phần dùng chung ra service thứ ba.

#### 3.7 Scope

| Scope | Số instance | Chi phí |
|---|---|---|
| `DEFAULT` (singleton) | 1 cho cả app | Không |
| `REQUEST` | 1 mỗi request | Tạo lại **cả chuỗi** phụ thuộc vào nó mỗi request |
| `TRANSIENT` | 1 mỗi chỗ inject | Thấp |

Repo không dùng `Scope.REQUEST`, và đó là có chủ ý. Cần thông tin của request thì truyền qua tham số (`@CurrentUser()`) thay vì inject `REQUEST`. Một provider request-scoped làm mọi thứ inject nó cũng thành request-scoped, chậm và khó đoán.

---

### 4. Pipeline của một request (đã đo)

Để có thứ tự này, mình dựng app Nest 11 có đúng cấu trúc của gateway: hai `APP_GUARD`, một guard ở controller, hai `APP_INTERCEPTOR`, một `useGlobalInterceptors`, một interceptor ở route, một pipe và một filter. Sau đó gọi thật 3 lần.

**Request bình thường:**

```
middleware(app.use)                      ← Express: helmet, cors, bodyLimit, cookieParser
guard: APP_GUARD #1 (JwtAuthGuard)       ← guard global, theo thứ tự khai báo trong providers
guard: APP_GUARD #2 (ThrottlerGuard)
guard: controller-level (@UseGuards)     ← rồi guard của controller, rồi của method
interceptor before: APP_INTERCEPTOR HttpMetrics
interceptor before: APP_INTERCEPTOR Audit
interceptor before: useGlobalInterceptors Response
interceptor before: route-level
pipe                                     ← ValidationPipe, ParseIntPipe… ngay trước handler
handler
interceptor after: route-level           ← chiều ra NGƯỢC chiều vào (như củ hành)
interceptor after: Response              ← bọc { success, data, timestamp }
interceptor after: Audit
interceptor after: HttpMetrics
```

**Guard ném lỗi** (`?deny=1`):

```
middleware(app.use)
guard: APP_GUARD #1  → throw UnauthorizedException
filter                                   ← nhảy thẳng tới filter
```

Không interceptor nào chạy, kể cả phần "before". Hệ quả thật trong repo:

- `AuditInterceptor` **không bao giờ** thấy lần bị 401/403 từ guard.
- Bản cũ đo metric bằng interceptor, nên `http_requests_total{status="401"}` luôn thiếu các lần này. Đã sửa bằng cách chuyển sang **middleware nghe sự kiện `finish`** của response (mục 8.2): `finish` luôn xảy ra, dù request bị chặn ở tầng nào. Audit các lần bị từ chối cũng làm theo cách đó (mục 8.3).
- ThrottlerGuard đứng **sau** JwtAuthGuard. Request không có token bị 401 trước khi kịp đếm, nên ThrottlerGuard không bảo vệ trước việc spam request không token. Route công khai vẫn được đếm vì `@Public()` cho qua JwtAuthGuard.

**Handler ném lỗi** (`?x=boom`):

```
… guard, interceptor before, pipe, handler (throw)
interceptor error: route-level → Response → Audit → HttpMetrics
filter
```

Lỗi đi ngược qua interceptor dưới dạng **error của Observable**. `tap({ error })` hoặc `catchError` thấy được lỗi, rồi filter mới định dạng response.

Thứ tự interceptor global là: các `APP_INTERCEPTOR` theo thứ tự trong `providers`, **rồi mới** tới các `useGlobalInterceptors`. `APP_*` được đăng ký lúc `NestFactory.create`, còn `useGlobal*` gọi sau trong `main.ts`.

---

### 5. Guard: xác thực, phân quyền, chặn spam

Guard trả lời đúng một câu: *request này có được vào handler không?* Nó trả `true`/`false` (`false` thành 403) hoặc ném exception.

#### 5.1 `JwtAuthGuard`: Passport cộng `@Public()`

[jwt-auth.guard.ts](../packages/nest-common/src/auth/jwt-auth.guard.ts):

```ts
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) { super(); }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),   // metadata trên method
      context.getClass(),     // metadata trên controller
    ]);
    if (isPublic) return true;
    return super.canActivate(context);   // giao cho Passport
  }
}
```

Guard này không tự verify JWT. `AuthGuard('jwt')` của `@nestjs/passport` gọi strategy tên `'jwt'`, tức [jwt.strategy.ts](../services/api-gateway/src/auth/jwt.strategy.ts):

```ts
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {   // tên mặc định 'jwt'
  constructor(private prisma: PrismaService, configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: resolveJwtSecret(configService),
    });
  }

  async validate(payload: JwtPayload) {           // chỉ chạy khi chữ ký và hạn đều hợp lệ
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, name: true },
    });
    if (!user) throw new UnauthorizedException();
    return user;                                  // Passport gán vào req.user
  }
}
```

Luồng đầy đủ:

```
JwtAuthGuard.canActivate
  └─ @Public()? → true
  └─ AuthGuard('jwt') → passport-jwt
        ├─ lấy "Bearer xxx" từ header
        ├─ kiểm chữ ký + exp bằng secret      (sai → 401, validate không chạy)
        └─ JwtStrategy.validate(payload)       (1 query DB)
              └─ return user → req.user = user
```

`validate` tra DB nên user bị xóa sẽ mất quyền ngay, dù token còn hạn. Đổi lại, **mỗi request có token tốn 1 query**. Role cũng lấy từ DB chứ không tin role trong token, nên hạ quyền một người có hiệu lực ngay.

Đăng ký global trong [app.module.ts](../services/api-gateway/src/app.module.ts):

```ts
{ provide: APP_GUARD, useClass: JwtAuthGuard },
{ provide: APP_GUARD, useClass: ThrottlerGuard },
```

Mặc định là **đóng**: mọi route cần đăng nhập, trừ route được đánh dấu `@Public()`. Quên đánh dấu thì route bị khóa, chứ không bị mở toang. Đây là hướng an toàn.

#### 5.2 Lỗi đã gặp: JwtAuthGuard chạy hai lần (đã sửa)

Vì `JwtAuthGuard` đã global, code cũ trong [lessons.controller.ts](../services/api-gateway/src/http/lessons.controller.ts) làm nó chạy **lần thứ hai**:

```ts
@Post()
@UseGuards(JwtAuthGuard, RolesGuard)   // JwtAuthGuard ở đây là thừa
@Roles(Role.ADMIN)
create(@Body() dto: CreateLessonDto) { … }
```

Phép đo ở mục 4 cho thấy `guard:Auth#1` (global) rồi `guard:Auth#2` (controller). Mỗi lần là một lần `JwtStrategy.validate`, tức **2 query `user.findUnique` cho một request**. Có 82 chỗ như vậy trong 28 file của gateway.

Đã sửa: `@UseGuards(JwtAuthGuard, RolesGuard)` thành `@UseGuards(RolesGuard)`; `@UseGuards(JwtAuthGuard)` đứng một mình thì xóa hẳn. Không đổi hành vi: `JwtAuthGuard` ở controller cũng đọc `@Public()` theo cùng quy tắc với bản global, nên chạy lại nó không thêm lớp bảo vệ nào.

Bài học: guard đăng ký global thì **đừng** gắn lại ở controller. Muốn biết một guard có phải global không, tìm `APP_GUARD` trong [app.module.ts](../services/api-gateway/src/app.module.ts).

#### 5.3 `OptionalJwtAuthGuard`: khách cũng được, có token thì nhận diện

[optional-jwt-auth.guard.ts](../packages/nest-common/src/auth/optional-jwt-auth.guard.ts) dùng cho route mà khách vào được, nhưng nếu đã đăng nhập thì lưu kết quả theo user (nộp đề thi thử, feature flag):

```ts
canActivate(context) {
  const token = ExtractJwt.fromAuthHeaderAsBearerToken()(request);
  if (!token) { request.user = null; return true; }   // khách
  return super.canActivate(context);
}
handleRequest(err, user) {
  if (err || !user) return null;   // token hỏng → coi như khách, KHÔNG ném 401
  return user;
}
```

`handleRequest` là hook của Passport. Bản mặc định ném 401 khi lỗi, bản này nuốt lỗi và trả `null`.

Cách dùng đúng phải có **cả hai** decorator ([mock-exams.controller.ts](../services/api-gateway/src/http/mock-exams.controller.ts)):

```ts
@Post(":examId/submit")
@Public()                          // cho qua JwtAuthGuard global
@UseGuards(OptionalJwtAuthGuard)   // rồi tự nhận diện nếu có token
```

Thiếu `@Public()` thì guard global chặn khách trước khi `OptionalJwtAuthGuard` kịp chạy.

#### 5.4 `RolesGuard`

[roles.guard.ts](../packages/nest-common/src/auth/roles.guard.ts):

```ts
canActivate(context) {
  const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
    context.getHandler(), context.getClass(),
  ]);
  if (!requiredRoles?.length) return true;          // route không yêu cầu role
  const { user } = context.switchToHttp().getRequest<AuthRequest>();
  return user != null && requiredRoles.includes(user.role);   // false → 403
}
```

`RolesGuard` **phải chạy sau** guard gán `req.user`. Global guard luôn chạy trước guard của controller nên điều kiện này được bảo đảm.

#### 5.5 Hai lớp chặn spam

| | `ThrottlerGuard` (`@nestjs/throttler`) | `SlidingWindowRateLimitGuard` (tự viết) |
|---|---|---|
| Phạm vi | Global, mọi route | Chỉ `AuthController` (`@UseGuards` ở class) |
| Cấu hình | `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])`; ghi đè bằng `@Throttle(...)` | `@RateLimit(limit, windowSec)` |
| Lưu đếm | Bộ nhớ của từng pod | Redis, chung mọi pod |
| Thuật toán | Cửa sổ cố định | Cửa sổ trượt (sorted set) |

Trên route đăng ký ([auth.controller.ts](../services/api-gateway/src/auth/auth.controller.ts)), cả hai cùng áp dụng:

```ts
@Public()
@RateLimit(3, 3600)                               // 3 lần/giờ/IP, đếm chung mọi pod
@Throttle({ default: { ttl: 60_000, limit: 5 } }) // 5 lần/phút/IP/pod, chặn dồn dập
@Post("register")
```

Throttler lưu trong RAM nên với 2 pod, giới hạn thật gần gấp đôi. Cái cần chính xác (đăng ký, quên mật khẩu) phải dựa vào bản Redis.

[sliding-window.guard.ts](../packages/nest-common/src/rate-limit/sliding-window.guard.ts) chạy bốn lệnh trong một pipeline:

```ts
pipe.zremrangebyscore(key, 0, now - window);      // 1. bỏ các lần đã ra khỏi cửa sổ
pipe.zcard(key);                                  // 2. đếm số lần CÒN trong cửa sổ (trước lần này)
pipe.zadd(key, now, `${now}-${Math.random()}`);   // 3. ghi lần này
pipe.expire(key, config.windowSec + 1);           // 4. key tự xóa khi hết dùng
const count = results[1][1];                      // kết quả của lệnh 2
if (count >= config.limit) throw 429;
```

Ba chi tiết đáng để ý:

- **Member có `Math.random()`.** Sorted set không chứa trùng member. Hai request cùng mili-giây với member `"${now}"` sẽ chỉ tính là một.
- **Đếm trước rồi mới ghi.** `count` là số lần *trước* request này, nên so sánh bằng `>=`.
- **Lần bị từ chối vẫn được ghi.** Kẻ spam liên tục thì cửa sổ không bao giờ trống và bị chặn mãi. Người dùng thật bấm nhầm thêm một lần cũng phải chờ lâu hơn. Đây là đánh đổi có chủ ý.

So với `INCR` + `EXPIRE` (cửa sổ cố định): gửi 3 lần lúc 00:59 và 3 lần lúc 01:00 thì 6 request lọt trong 2 giây. Cửa sổ trượt luôn đếm đúng N giây gần nhất.

#### 5.6 Guard cho service gọi nội bộ

[internal-token.guard.ts](../services/api-gateway/src/insights/internal-token.guard.ts) cho Airflow gọi gateway bằng token dùng chung:

```ts
const expected = process.env.INTERNAL_API_TOKEN ?? "";
if (expected.length < 16) throw new ServiceUnavailableException(…);   // chưa cấu hình → đóng
if (typeof given !== "string" || !safeEqual(given, expected)) throw new UnauthorizedException(…);
```

Hai nguyên tắc:

- **Chưa cấu hình thì từ chối hết.** Nếu viết `if (!expected) return true`, môi trường quên đặt biến sẽ mở cửa cho mọi người.
- **So sánh hằng thời gian (`timingSafeEqual`).** `===` dừng ở ký tự sai đầu tiên. Đo thời gian phản hồi có thể dò ra token từng ký tự.

---

### 6. Custom decorator và metadata

Có hai loại decorator tự viết trong repo.

#### 6.1 Decorator gắn metadata (`SetMetadata`)

```ts
// public.decorator.ts
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

// roles.decorator.ts
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

// rate-limit.decorator.ts
export const RateLimit = (limit: number, windowSec: number) => SetMetadata(RATE_LIMIT_KEY, { limit, windowSec });

// raw-response.decorator.ts
export const RawResponse = () => SetMetadata(RAW_RESPONSE_KEY, true);
```

Decorator chỉ **dán nhãn** lên method hoặc class. Nó không tự làm gì. Guard hoặc interceptor đọc nhãn bằng `Reflector`:

| Hàm | Đọc ở đâu | Dùng khi |
|---|---|---|
| `reflector.get(KEY, ctx.getHandler())` | Chỉ method | Nhãn chỉ có nghĩa ở method (`@RateLimit`) |
| `reflector.getAllAndOverride(KEY, [handler, class])` | Method trước, không có thì lấy class | Method ghi đè class (`@Public`, `@Roles`) |
| `reflector.getAllAndMerge(KEY, [handler, class])` | Gộp cả hai thành mảng | Cộng dồn (role của class cộng role của method) |

Bẫy: `SlidingWindowRateLimitGuard` dùng `reflector.get(…, ctx.getHandler())`. Đặt `@RateLimit` ở **class** thì guard không thấy và không giới hạn gì cả.

#### 6.2 Decorator lấy tham số (`createParamDecorator`)

[current-user.decorator.ts](../packages/nest-common/src/auth/current-user.decorator.ts):

```ts
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUserPayload => {
    const user = ctx.switchToHttp().getRequest<AuthRequest>().user;
    if (!user) throw new UnauthorizedException('Authenticated user not found');
    return user;
  },
);

// dùng:
@Get("me")
me(@CurrentUser() user: AuthUserPayload) { … }
```

Lợi ích so với `@Req() req` rồi `req.user`:

- Handler có kiểu rõ ràng.
- Không phụ thuộc Express.
- Lỡ dùng trên route `@Public()` thì báo 401 rõ ràng, thay vì `user` là `undefined` và nổ ở dòng sau.

`_data` là đối số truyền vào decorator, ví dụ `@CurrentUser('id')`. Bản của repo bỏ qua nó: luôn trả cả object user.

#### 6.3 Gộp decorator: `applyDecorators`

Route admin lặp lại 3 dòng ở nhiều chỗ:

```ts
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@ApiBearerAuth()
```

Có thể gộp thành một decorator:

```ts
export const AdminOnly = () => applyDecorators(UseGuards(RolesGuard), Roles(Role.ADMIN), ApiBearerAuth());
```

Bài tập 2 làm việc này.

---

### 7. Pipe và DTO: kiểm dữ liệu vào

#### 7.1 `ValidationPipe` global

```ts
new ValidationPipe({
  whitelist: true,              // xóa field không có decorator trong DTO
  forbidNonWhitelisted: true,   // …và thay vì xóa thì báo 400
  transform: true,              // biến plain object thành instance DTO; ép kiểu theo khai báo
})
```

Với `{ "email": "a@b.c", "password": "12345678", "role": "ADMIN" }` gửi tới `/api/auth/register`:

- `whitelist` không có `forbid…`: `role` bị xóa âm thầm.
- Có `forbidNonWhitelisted` (như repo): trả 400 *"property role should not exist"*.

Đây là lớp chặn **mass assignment**: client tự thêm `role`, `isVerified`, `credits`… vào body.

#### 7.2 DTO

[register.dto.ts](../services/api-gateway/src/auth/dto/register.dto.ts):

```ts
export class RegisterDto {
  @ApiProperty() @IsEmail()
  email: string;

  @ApiProperty({ minLength: 8 }) @IsString() @MinLength(8)
  password: string;
}
```

DTO **phải là class**, không được là `interface` hay `type`. Interface biến mất khi biên dịch nên ValidationPipe không còn gì để kiểm.

`@ApiProperty` dành cho Swagger, còn `@Is…` dành cho validation. Hai bộ decorator độc lập nhau.

DTO dùng chung giữa gateway và service nằm ở [packages/nest-contracts/src/dto](../packages/nest-contracts/src/dto/).

#### 7.3 Lỗi đã gặp: kiểu inline không được kiểm (đã sửa)

Code cũ của [mock-exams.controller.ts](../services/api-gateway/src/http/mock-exams.controller.ts):

```ts
submit(@Body() body: { answers: Record<string, string> }, …)
```

Kiểu `{ answers: … }` viết inline nên metadata chỉ là `Object`. ValidationPipe thấy `Object` thì **bỏ qua hoàn toàn**: `whitelist` và `forbidNonWhitelisted` đều không áp dụng, và `answers` có thể là bất cứ thứ gì, kể cả object lồng `{"q1": {"$ne": ""}}` hay một mảng.

Đã sửa bằng class [SubmitMockExamDto](../services/api-gateway/src/http/dto/mock-exam.dto.ts). `class-validator` không có sẵn kiểu "object có giá trị là chuỗi", nên DTO tự viết validator `IsAnswerMap` bằng `registerDecorator`: tối đa 300 câu, mỗi đáp án là chuỗi ≤ 200 ký tự. Trước khi siết, phải kiểm **mọi client** đang gửi gì (web, Android, iOS đều gửi `{ answers: { [mãCâu]: đápÁn } }`); nếu không, `forbidNonWhitelisted` sẽ làm app cũ nhận 400.

#### 7.4 Microservice không có ValidationPipe

Gateway kiểm DTO xong mới gửi sang content-service qua gRPC dưới dạng JSON. Ở đầu kia, `handleGrpcDispatch` chỉ `JSON.parse` rồi gọi handler, không kiểm lại. Như vậy service con tin hoàn toàn vào gateway.

Cổng gRPC chỉ mở trong mạng nội bộ: mạng Docker Compose, hoặc Service `ClusterIP` trên K8s. Trên K8s, [grpc-services-networkpolicy.yaml](../infra/k8s/grpc-services-networkpolicy.yaml) chỉ cho pod `api-gateway` vào cổng gRPC. Không có policy này (như trước đây), bất kỳ pod nào trong cluster cũng gọi thẳng được content-service và bỏ qua mọi kiểm tra của gateway. Lưu ý: NetworkPolicy chỉ có tác dụng khi CNI của cluster hỗ trợ (Calico, Cilium…); Docker Compose trên máy dev không có lớp bảo vệ này.

#### 7.5 Pipe có sẵn cho tham số

```ts
@Get(":id")
findOne(@Param("id", ParseIntPipe) id: number) { … }   // "abc" → 400 thay vì NaN đi xuống DB
```

Có `transform: true` thì `@Param('id') id: number` cũng được ép kiểu. Nhưng `"abc"` sẽ thành `NaN` chứ không báo lỗi. `ParseIntPipe` chặt hơn.

---

### 8. Interceptor: bọc response, đo, ghi audit

Interceptor bao quanh handler như một lớp vỏ:

```ts
intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
  // code ở đây chạy TRƯỚC handler
  return next.handle().pipe(
    // operator ở đây chạy SAU handler, trên giá trị/lỗi nó trả về
  );
}
```

`next.handle()` trả về một **Observable** chứa kết quả của handler (Nest tự bọc Promise thành Observable). Không gọi `next.handle()` thì handler không chạy, đây là cách làm cache.

| Operator | Dùng để | Ví dụ trong repo |
|---|---|---|
| `map` | Đổi giá trị trả về | `ResponseInterceptor` |
| `tap({ next, error })` | Làm việc phụ, không đổi giá trị | `AuditInterceptor` (phần ghi thành công) |
| `catchError` | Bắt lỗi; phải ném lại hoặc trả giá trị khác | `AuditInterceptor` |
| `timeout` | Giới hạn thời gian | `GrpcDispatchClient` |

#### 8.1 `ResponseInterceptor`: bọc mọi response

[response.interceptor.ts](../packages/nest-common/src/interceptors/response.interceptor.ts):

```ts
return next.handle().pipe(
  map((data) => {
    const isRaw = this.reflector.getAllAndOverride<boolean>(RAW_RESPONSE_KEY, [handler, class]);
    if (isRaw) return data;
    return { success: true, data, timestamp: new Date().toISOString() };
  }),
);
```

Mọi API trả `{ success: true, data: …, timestamp }`. Riêng `/metrics` đánh dấu `@RawResponse()` vì Prometheus cần text thô.

Bẫy: route dùng `@Res()` (không có `passthrough: true`) thì tự ghi response, và interceptor không bọc được. Route auth dùng `@Res({ passthrough: true })` để vừa set cookie vừa giữ interceptor.

#### 8.2 Đo cho Prometheus: vì sao là middleware, không phải interceptor

Bản đầu đo bằng interceptor: `tap({ next, error })` quanh `next.handle()`. Cách đó **bỏ sót** mọi request bị chặn trước khi tới interceptor: 401/403 từ guard, 429 từ throttler, 413 từ body limit (mục 4). Dashboard vì vậy không bao giờ thấy một đợt tấn công dò token.

Bản hiện tại là [http-metrics.middleware.ts](../services/api-gateway/src/metrics/http-metrics.middleware.ts):

```ts
use(req: Request, res: Response, next: NextFunction): void {
  const endTimer = this.histogram.startTimer();
  res.on("finish", () => {
    // req.route chỉ có SAU khi Express khớp route → đọc lúc response xong, không đọc lúc vào
    const labels = { method: req.method, route: routeLabel(req), status: String(res.statusCode) };
    this.counter.inc(labels);
    endTimer(labels);
  });
  next();
}
```

Đăng ký trong `AppModule` bằng middleware dạng class (để được inject metric):

```ts
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(HttpMetricsMiddleware, AuthDeniedAuditMiddleware).forRoutes("{*splat}");
  }
}
```

- **Nhãn là mẫu route, không phải URL thật.** `routeLabel` trả `"/api/lessons/:lessonNumber"`, không trả `"/api/lessons/12"`. Mỗi giá trị nhãn khác nhau là một time series trong Prometheus; URL thật có id thì mỗi bài học sinh một series, gọi là bùng nổ cardinality.
- **`finish` luôn xảy ra** khi response gửi xong, dù request dừng ở guard, pipe, handler hay filter. Đây là điểm đo đúng cho mọi thứ "về request".
- `@InjectMetric("http_requests_total")` lấy metric khai báo bằng `makeCounterProvider` trong `app.module.ts`. Đây vẫn là DI với token chuỗi.

Quy tắc chọn: việc cần **giá trị trả về** của handler (bọc response, cache) → interceptor. Việc cần **mọi** request kể cả bị chặn (đo, log truy cập) → middleware nghe `finish`.

#### 8.3 `AuditInterceptor`: ghi lại ai làm gì

[audit.interceptor.ts](../packages/nest-common/src/audit/audit.interceptor.ts):

```ts
const user = req.user;
if (!user) return next.handle();          // khách: không audit

return next.handle().pipe(
  tap(() => { void this.auditService.log({ …, success: true }); }),
  catchError((err: Error) => {
    void this.auditService.log({ …, success: false, errorMessage: err.message });
    return throwError(() => err);         // BẮT BUỘC ném lại
  }),
);
```

- **`void this.auditService.log(...)`** là ghi kiểu bắn rồi quên. Response không phải chờ MongoDB, và `void` cho ESLint biết bỏ Promise ở đây là cố ý. Bên trong `AuditService.log` còn `.catch(() => {})`, nên Mongo chết cũng không làm hỏng request.
- **`catchError` phải `throwError` lại.** Nếu `return of(null)` thì lỗi bị nuốt: client nhận `200 { data: null }` thay vì 404/500.
- **Tại sao không `subscribe()` trong interceptor?** `subscribe` khởi chạy handler thêm một lần nữa (Observable lạnh). Handler sẽ chạy hai lần, ví dụ tạo hai bài học. Chỉ dùng operator trong `.pipe()`.
- **Interceptor này không thấy 401/403 từ guard** (đã đo ở mục 4). Các lần bị từ chối được ghi bởi [auth-denied-audit.middleware.ts](../services/api-gateway/src/audit/auth-denied-audit.middleware.ts), cũng nghe `finish`:
  - ghi mọi **403** (đã đăng nhập, không đủ quyền), kèm `userId`;
  - ghi **401 có gửi token** (token sai, hết hạn), `userId: null`;
  - **bỏ qua** 401 không có token: chỉ là "chưa đăng nhập". ThrottlerGuard chạy sau JwtAuthGuard nên không chặn được loại này; ghi hết thì bot spam request trống là làm đầy MongoDB.

---

### 9. Exception filter: một định dạng lỗi cho cả API

#### 9.1 `AllExceptionsFilter`

[all-exceptions.filter.ts](../packages/nest-common/src/filters/all-exceptions.filter.ts) có `@Catch()` để trống, tức bắt **mọi thứ**:

```
exception
 ├─ HttpException (NotFound, BadRequest, ThrottlerException…)
 │    → status = getStatus(); message lấy từ body (mảng lỗi validation thì nối bằng ", ")
 │    → 5xx thì gửi Sentry
 ├─ lỗi từ microservice ({ statusCode, message } hoặc { status: 'error', message })
 │    → resolveMicroserviceError() đổi ra HTTP status
 ├─ Error thường (bug)          → 500, log stack, gửi Sentry
 └─ thứ khác (throw "chuỗi")    → 500, log, gửi Sentry
```

Mọi lỗi ra client đều cùng một dạng:

```json
{ "success": false, "error": { "code": "NOT_FOUND", "message": "…" }, "timestamp": "…", "path": "/api/…" }
```

Client (web, Android, iOS, Flutter) chỉ cần một hàm đọc lỗi.

#### 9.2 Đổi lỗi microservice ra HTTP

[rpc-error.ts](../packages/nest-common/src/utils/rpc-error.ts) có một quyết định đáng học:

```ts
// 401/403 của API mình nghĩa là "token của BẠN không hợp lệ" → client sẽ refresh / đăng xuất.
// Lỗi xác thực của một dịch vụ khác (sai API key…) là lỗi phía server: không chuyển nguyên mã.
if (err.statusCode === 401 || err.statusCode === 403) {
  return { status: HttpStatus.BAD_GATEWAY, … };
}
```

Nếu gateway trả nguyên 401 khi Stripe từ chối API key, app mobile sẽ hiểu là token người dùng hết hạn và **đăng xuất người dùng**. Lỗi phía server phải trả mã 5xx.

#### 9.3 Filter phía microservice

[rpc-http-exception.filter.ts](../services/exam-service/src/filters/rpc-http-exception.filter.ts) đổi `HttpException` thành object `{ statusCode, message }` để gửi qua gRPC:

```ts
@Catch(HttpException)
export class RpcHttpExceptionFilter extends BaseRpcExceptionFilter {
  override catch(exception: HttpException): Observable<never> {
    return throwError(() => ({ statusCode: exception.getStatus(), message }));
  }
}
```

Filter của microservice trả về **Observable**, không ghi vào `response` như HTTP. Thực tế filter này hiếm khi được gọi. `handleGrpcDispatch` đã `try/catch` mọi lỗi và đóng vào trường `error` của message (mục 12), nên lỗi gần như không bao giờ thoát ra tới tầng filter.

---

### 10. Middleware

Repo dùng middleware dạng **hàm Express** đăng ký bằng `app.use`. Ví dụ [body-limit.middleware.ts](../services/api-gateway/src/body-limit.middleware.ts):

```ts
export function bodyLimitMiddleware(req: Request, res: Response, next: NextFunction) {
  const length = Number(req.headers["content-length"] ?? 0);
  if (length > DEFAULT_BODY_LIMIT_BYTES && !allowsLargeBody(req.path)) {
    res.status(413).json({ success: false, error: { code: "PAYLOAD_TOO_LARGE", … } });
    return;                       // không gọi next() → dừng tại đây
  }
  next();
}
```

Middleware chạy **trước** khi body được parse. Vì vậy nó chặn được body 8 MB chỉ dựa vào header, không phải đọc 8 MB vào RAM. Guard và pipe chạy sau khi body đã parse xong, quá muộn cho việc này.

Cách thứ hai của Nest là middleware dạng class, đăng ký trong module:

```ts
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(BodyLimitMiddleware).forRoutes('api/*');
  }
}
```

| | `app.use(fn)` | `consumer.apply(Class)` |
|---|---|---|
| Inject dependency | Không | Có (`@Injectable`) |
| Chọn route | Tự kiểm `req.path` | `forRoutes` / `exclude` |
| Có trong e2e test (`imports: [AppModule]`) | **Không**, phải gọi lại | Có |

Middleware **không biết handler nào sẽ chạy**: không có `ExecutionContext`, không đọc được `@Public()`. Việc cần biết route đích (phân quyền) thì làm bằng guard.

---

### 11. Vòng đời: init và tắt gọn

```
Khởi động                            Tắt (SIGTERM, cần enableShutdownHooks)
─────────                            ──────────────────────────────────────
constructor (DI)                     onModuleDestroy()
onModuleInit()        ← await        beforeApplicationShutdown(signal)
onApplicationBootstrap()             (đóng server HTTP/gRPC)
app.listen()                         onApplicationShutdown(signal)
```

Ví dụ trong repo:

| Class | Hook | Làm gì |
|---|---|---|
| [PrismaService](../packages/nest-prisma/src/prisma.service.ts) | `onModuleInit` | `$connect()`: lỗi DB lộ ra ngay lúc khởi động, không đợi request đầu |
| [GrpcDispatchClient](../packages/nest-common/src/grpc/grpc-dispatch.client.ts) | `onModuleInit` | `getService()`: client gRPC chỉ sẵn sàng sau khi module init |
| `ContentMsController`, `ExamMsController` | `onModuleInit` | Dựng bảng `routes` (pattern → hàm) |
| `KafkaProducerService`, `MqttBus`, `PushService` | `onModuleDestroy` | Đóng kết nối Kafka/MQTT/APNs |

- **Không có `enableShutdownHooks()`** thì SIGTERM giết tiến trình ngay, và không hook tắt nào chạy. K8s gửi SIGTERM ở mỗi lần rolling update, nên request đang dở bị cắt ngang và message Kafka chưa flush bị mất.
- **Không làm việc async trong constructor.** Constructor không `await` được. Việc cần chờ (kết nối, nạp dữ liệu) đặt trong `onModuleInit`.
- `PrismaService` chỉ có `onModuleInit`, không có `onModuleDestroy` để gọi `$disconnect()`. Pool kết nối chỉ đóng khi tiến trình thoát. Bài tập 5 bổ sung việc này.

---

### 12. Microservice gRPC: gateway gọi content/exam

#### 12.1 Một RPC duy nhất: `Dispatch`

[content.proto](../packages/nest-contracts/proto/content.proto):

```proto
service ContentService {
  rpc Dispatch (DispatchRequest) returns (DispatchResponse);
}
message DispatchRequest  { string pattern = 1; string payload = 2; }   // payload là JSON
message DispatchResponse { string result  = 1; string error   = 2; }
```

Repo không khai báo mỗi chức năng một RPC có kiểu riêng. Nó dùng **một RPC chung** mang `pattern` (ví dụ `content.lessons.get`) và payload JSON. Đây là đánh đổi có chủ ý:

- ✅ Thêm chức năng không phải sửa `.proto` và sinh lại code. Code cũ dùng `ClientProxy.send(pattern, data)` (kiểu TCP của Nest) chuyển sang gRPC gần như không phải sửa.
- ❌ Mất cái hay nhất của gRPC: kiểu dữ liệu chặt chẽ và tương thích ngược do protobuf kiểm. Payload sai chỉ lộ ra lúc chạy.

#### 12.2 Phía server

[content.ms.controller.ts](../services/content-service/src/content.ms.controller.ts):

```ts
onModuleInit() {
  this.routes = {
    [CONTENT_PATTERNS.GET_LESSONS]: (data) => this.getLessons(data as {…}),
    …
  };
}

@GrpcMethod("ContentService", "Dispatch")
dispatch(data: GrpcDispatchRequest) {
  return handleGrpcDispatch(this.routes, data);
}
```

[dispatch.util.ts](../packages/nest-common/src/grpc/dispatch.util.ts) tra `routes[pattern]`, `JSON.parse` payload, gọi handler. Có lỗi thì **không ném** mà đóng lỗi thành chuỗi trong trường `error`:

- `HttpException` thành `{"statusCode":404,"message":"…"}`.
- `Error` thường chỉ còn `message`.

#### 12.3 Phía client: hạn chót và circuit breaker

[microservices.module.ts](../services/api-gateway/src/microservices/microservices.module.ts) đăng ký client gRPC bằng `ClientsModule.registerAsync` và đặt tên `"CONTENT_SERVICE"`. Controller dùng như sau:

```ts
constructor(@Inject("CONTENT_SERVICE") private readonly contentClient: ClientProxy) {}

findAll() {
  return firstValueFrom(this.contentClient.send(CONTENT_PATTERNS.GET_LESSONS, {…}));
}
```

Bên dưới là [GrpcDispatchClient](../packages/nest-common/src/grpc/grpc-dispatch.client.ts):

```
send(pattern, data)
  ├─ breaker OPEN?                → ném { statusCode: 503 } ngay, không gọi
  ├─ dispatch(...).pipe(timeout(10s))
  │    ├─ quá hạn                 → breaker ghi lỗi, ném { statusCode: 504 }
  │    └─ mất kết nối gRPC…       → breaker ghi lỗi, ghi log chi tiết, ném { statusCode: 503 }
  │                                 (không đưa "14 UNAVAILABLE…" ra cho client)
  ├─ response.error có giá trị
  │    ├─ 5xx / lỗi hạ tầng       → breaker ghi lỗi
  │    ├─ 4xx / "không tồn tại"   → breaker ghi THÀNH CÔNG (service vẫn sống)
  │    └─ ném { statusCode, message } → AllExceptionsFilter → HTTP
  └─ OK                           → JSON.parse(result)
```

- **Không có timeout** thì content-service treo kéo gateway treo theo. Request dồn lại, hết bộ nhớ, và gateway chết theo. Đây là lỗi lan truyền (cascading failure).
- **Circuit breaker** ([circuit-breaker.ts](../packages/nest-common/src/grpc/circuit-breaker.ts)): trong 20 lần gọi gần nhất, nếu từ 10 lần trở lên và lỗi ≥ 50% thì mở mạch 30 giây. Lúc mở, gateway trả 503 ngay thay vì chờ 10 giây mỗi request. Hết 30 giây thì cho **một** request thử (HALF_OPEN).
- **Lỗi nghiệp vụ không tính là service chết.** Nếu 404 cũng làm mở mạch, người dùng tìm bài học không tồn tại vài lần là cả hệ thống báo 503.

Đường đi của một lỗi 404, từ đầu tới cuối:

```
content-service: throw new NotFoundException("Bài học không tồn tại")
  → handleGrpcDispatch: { error: '{"statusCode":404,"message":"Bài học không tồn tại"}' }
  → gRPC
  → GrpcDispatchClient: toRpcError → throw { statusCode: 404, message }
  → controller: firstValueFrom ném lại
  → AllExceptionsFilter → resolveMicroserviceError → 404
  → client: { success:false, error:{ code:"NOT_FOUND", message:"Bài học không tồn tại" } }
```

---

### 13. CQRS trong exam-service

`@nestjs/cqrs` tách luồng **ghi** (Command) và luồng **đọc** (Query) thành các class riêng, đi qua bus thay vì gọi service trực tiếp.

```
ExamMsController
  └─ commandBus.execute(new SubmitExamCommand(examId, answers, userId))
        └─ SubmitExamHandler.execute()        ← @CommandHandler(SubmitExamCommand)
              ├─ mockExamsService.submit()    ← chấm điểm + ghi DB + ghi OutboxEvent (cùng transaction)
              └─ eventBus.publish(new ExamSubmittedEvent(…))
                    └─ các @EventsHandler(ExamSubmittedEvent) chạy (trong cùng tiến trình)
```

[submit-exam.handler.ts](../services/exam-service/src/modules/mock-exams/commands/submit-exam.handler.ts):

```ts
@CommandHandler(SubmitExamCommand)
export class SubmitExamHandler implements ICommandHandler<SubmitExamCommand> {
  constructor(private readonly mockExamsService: MockExamsService, private readonly eventBus: EventBus) {}

  async execute(command: SubmitExamCommand) {
    const result = await this.mockExamsService.submit(command.examId, command.answers, command.userId);
    this.eventBus.publish(new ExamSubmittedEvent({ … }));
    return result;
  }
}
```

Có hai loại "sự kiện", rất dễ nhầm:

| | `EventBus` (CQRS) | Kafka `edu.exam.submitted` |
|---|---|---|
| Phạm vi | Trong một tiến trình | Giữa các service |
| Mất khi crash | Có | Không: ghi vào bảng `OutboxEvent` **cùng transaction** với kết quả thi, rồi `OutboxRelayService` đẩy lên Kafka |

Comment trong handler giải thích lý do bản cũ bị bỏ: gửi Kafka ngay sau khi ghi DB thì nếu tiến trình chết ở giữa, DB có kết quả nhưng Kafka không có sự kiện. Đây là **Transactional Outbox** (xem [learn-kafka.md](./learn-kafka.md)).

Khi nào **không** nên dùng CQRS: CRUD đơn giản như content-service. Thêm Command + Handler + đăng ký cho mỗi thao tác chỉ tốn công. Repo chỉ dùng ở exam-service, nơi nộp bài kéo theo nhiều tác dụng phụ.

---

### 14. Việc chạy nền: `@Cron` nhiều pod và BullMQ

#### 14.1 `@Cron` chạy ở **mọi** pod

[push.scheduler.ts](../services/api-gateway/src/push/push.scheduler.ts):

```ts
@Cron("0 9 * * *", { timeZone: "Asia/Ho_Chi_Minh" })
async sendDailyReminders() {
  if (!(await claimCronRun(this.prisma, "push.daily-srs", vietnamDate()))) return;
  …gửi thông báo…
}
```

`ScheduleModule.forRoot()` chạy cron **trong mỗi tiến trình**. Gateway có ít nhất 2 pod (HPA), nên thiếu dòng `claimCronRun` thì mỗi người dùng nhận 2 thông báo.

[claimCronRun](../packages/nest-prisma/src/cron-run.ts) ghi một dòng `(name, slot)` có khóa chính. Pod ghi được đầu tiên thì chạy, pod sau gặp lỗi P2002 (trùng khóa) thì bỏ qua.

Advisory lock **không đủ**. Pod A chạy xong trong 2 giây rồi nhả khóa, pod B nổ trễ 300 ms vẫn lấy được khóa và chạy lại. Cần ghi nhớ "lượt này **đã** chạy", không chỉ "đang chạy".

#### 14.2 BullMQ: hàng đợi job bền

Việc nặng hoặc cần thử lại (gửi email hàng loạt) được đưa vào queue Redis, rồi worker xử lý ([email-broadcast.processor.ts](../services/api-gateway/src/email-template/email-broadcast.processor.ts)):

```ts
@Processor(EMAIL_BROADCAST_QUEUE)
export class EmailBroadcastProcessor extends WorkerHost {
  async process(job: Job<SendTemplateJobData | ComposeJobData>) {
    if (job.name === "send-template") …
    else if (job.name === "compose") …
  }
}
```

| | `@Cron` | BullMQ |
|---|---|---|
| Kích hoạt | Theo giờ | Khi có job được thêm vào |
| Nhiều pod | Pod nào cũng chạy, phải tự khóa | Redis giao mỗi job cho **đúng một** worker |
| Pod chết giữa chừng | Mất lượt | Job quay lại queue, worker khác làm |
| Thử lại | Tự viết | `attempts`, `backoff` có sẵn |

---

### 15. WebSocket gateway (signaling-service)

[signaling.gateway.ts](../services/signaling-service/src/signaling/signaling.gateway.ts):

```ts
@WebSocketGateway({ cors: {…}, namespace: "/signal" })
export class SignalingGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Server;

  async handleConnection(client: Socket) {
    const token = client.handshake.auth?.token;
    const payload = token ? verifyWsToken(token) : null;
    if (!payload) { client.disconnect(); return; }    // tự kiểm, không dùng guard
    client.data.userId = payload.sub;
    …
  }
}
```

**Bẫy quan trọng nhất của WebSocket trong Nest: guard không chạy ở `handleConnection`.** `@UseGuards(WsJwtGuard)` chỉ áp dụng cho các handler `@SubscribeMessage`. Vì vậy `handleConnection` phải tự kiểm token và `disconnect()`. Nếu không, ai cũng kết nối được và nhận sự kiện `presence-update` phát cho cả server.

[WsJwtGuard](../services/signaling-service/src/auth/ws-jwt.guard.ts) khác guard HTTP ở ba điểm:

- Dùng `context.switchToWs().getClient()` thay vì `switchToHttp().getRequest()`.
- Token nằm trong `client.handshake.auth.token`, không nằm ở header.
- Lưu user vào `client.data`. Nó sống suốt kết nối, không theo từng message như `req.user`.

`handleDisconnect` bọc `try/catch`. Lúc tắt app, socket ngắt **sau** khi Redis đã đóng. Không bắt lỗi thì thành unhandled rejection và tiến trình có thể sập giữa lúc đang tắt.

---

### 16. Config

```ts
ConfigModule.forRoot({ isGlobal: true, load: [configuration] })
```

[configuration.ts](../packages/nest-common/src/config/configuration.ts) gom biến môi trường thành object có cấu trúc. Code đọc bằng đường dẫn:

```ts
config.get<string>("redis.url")
config.get<string[]>("cors.origins")
```

- `config.get<T>()` **không kiểm kiểu**. `<number>` chỉ là lời hứa với TypeScript. `port` dùng `parseInt` ngay trong `configuration.ts` là vì vậy.
- **Giá trị mặc định cho secret rất nguy hiểm.** `jwt.secret` mặc định là `'change-me-in-production'`, và chuỗi này nằm công khai trong repo. [jwt-secret.ts](../services/api-gateway/src/auth/jwt-secret.ts) chặn: ở production mà secret thiếu hoặc là giá trị mặc định thì **không khởi động**. Thà sập lúc deploy còn hơn chạy với secret ai cũng biết, vì khi đó ai cũng tự ký được token admin.
- Cách chặt hơn là `ConfigModule.forRoot({ validationSchema })` (Joi) hoặc `validate` (class-validator): thiếu biến bắt buộc thì app dừng ngay khi khởi động. Repo chưa làm. Đây là bài tập 6.

---

### 17. Test

#### 17.1 Unit test: thay dependency bằng mock

[auth.service.spec.ts](../services/api-gateway/src/auth/auth.service.spec.ts):

```ts
const module: TestingModule = await Test.createTestingModule({
  providers: [
    AuthService,
    { provide: PrismaService, useValue: prisma },      // object có jest.fn()
    { provide: JwtService, useValue: jwtService },
    { provide: ConfigService, useValue: { get: jest.fn() } },
    { provide: MailService, useValue: { … } },
  ],
}).compile();
service = module.get(AuthService);
```

`Test.createTestingModule` dựng một module DI nhỏ. `useValue` thay provider thật bằng mock theo **cùng token**, và `AuthService` không biết mình đang chạy trong test.

Test guard hoặc interceptor không cần module. Tự tạo `ExecutionContext` giả:

```ts
const ctx = {
  getHandler: () => handler,
  getClass: () => Controller,
  switchToHttp: () => ({ getRequest: () => ({ user: { role: 'ADMIN' } }) }),
} as unknown as ExecutionContext;

expect(new RolesGuard(reflector).canActivate(ctx)).toBe(true);
```

Test interceptor thì truyền `next` trả về `of(value)` hoặc `throwError(() => err)`, rồi kiểm Observable kết quả bằng `lastValueFrom`.

#### 17.2 E2E: dựng cả app

[app.e2e-spec.ts](../services/test/app.e2e-spec.ts):

```ts
const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
app = moduleFixture.createNestApplication<NestExpressApplication>({ rawBody: true });
configureApp(app);   // đúng hàm main.ts gọi
await app.init();
```

**Lỗi đã gặp (đã sửa):** `useGlobal*` và `app.use` nằm trong `main.ts`, không nằm trong `AppModule`, nên bản cũ của test phải tự chép lại. Bản chép đã **lệch**:

- E2E thiếu `forbidNonWhitelisted: true`. Request có field lạ được 201 trong test nhưng 400 trên production.
- E2E thiếu `bodyLimitMiddleware`, `helmet`, `trust proxy`.

Cách chữa: mọi cấu hình đó chuyển vào [configure-app.ts](../services/api-gateway/src/configure-app.ts). `main.ts` và test cùng gọi `configureApp(app)`, nên không thể lệch nữa. Test e2e có thêm ca kiểm đúng chỗ từng lệch: gửi `role: "ADMIN"` khi đăng ký phải nhận 400.

Ghi đè guard trong e2e khi cần:

```ts
Test.createTestingModule({ imports: [AppModule] })
  .overrideGuard(ThrottlerGuard).useValue({ canActivate: () => true })
  .overrideProvider(PrismaService).useValue(prismaMock)
```

---

### 18. Bảng bẫy hay gặp

| Triệu chứng | Nguyên nhân | Cách sửa |
|---|---|---|
| *"Nest can't resolve dependencies of X (?, Y)"* | Provider chưa có trong module, chưa được export, hoặc import bằng `import type` | Thêm vào `providers`, `exports`/`imports`; bỏ `type` |
| Route mới luôn 401 | `JwtAuthGuard` global, quên `@Public()` | Thêm `@Public()` nếu route thật sự công khai |
| `req.user` là `undefined` trong `RolesGuard` | Guard gán user chạy sau, hoặc route `@Public()` | Đặt guard xác thực trước; route có role thì không `@Public()` |
| Mỗi request có token tốn 2 query user | `@UseGuards(JwtAuthGuard)` lặp lại guard global | Bỏ `JwtAuthGuard` khỏi `@UseGuards` (đã sửa trong repo, mục 5.2) |
| Field lạ lọt vào DB | DTO là `interface`/kiểu inline | Dùng class có decorator `class-validator` (ví dụ `SubmitMockExamDto`, mục 7.3) |
| `@RateLimit` đặt ở class không có tác dụng | Guard đọc bằng `reflector.get(…, getHandler())` | Đặt ở method, hoặc sửa guard dùng `getAllAndOverride` |
| Response không được bọc `{success,data}` | Dùng `@Res()` không `passthrough` | `@Res({ passthrough: true })` |
| Handler chạy 2 lần | `subscribe()` trong interceptor | Chỉ dùng operator trong `pipe()` |
| Lỗi bị nuốt, client nhận 200 | `catchError` trả `of(...)` | `return throwError(() => err)` |
| Cron chạy 2 lần | Nhiều pod | `claimCronRun` hoặc chuyển sang BullMQ |
| Metric/audit thiếu 401, 403, 429 | Đo bằng interceptor, mà guard chặn trước interceptor | Middleware nghe `res.on("finish")` (mục 8.2) |
| Rolling update làm mất request | Thiếu `enableShutdownHooks()` | Gọi trong `main.ts`; đóng kết nối ở `onModuleDestroy` |
| Test pass nhưng production 400 | E2E tự cấu hình pipe khác `main.ts` | Dùng chung `configureApp()` (đã làm, mục 17.2) |
| Trace OpenTelemetry trống | `import "./tracing"` không đứng đầu | Đưa lên dòng đầu `main.ts` |
| Ai cũng kết nối được WebSocket | Tin rằng `@UseGuards` bảo vệ `handleConnection` | Tự kiểm token trong `handleConnection` |

---

### 19. Bài tập

Mỗi bài dựa trên code thật và có cách tự kiểm. Làm trên một branch riêng.

**Phần A: đọc hiểu các lỗi đã được sửa trong repo.** Mỗi bài, đọc code hiện tại rồi trả lời câu hỏi. Lịch sử thay đổi xem bằng `git log -p -- <file>`.

**A1. Guard chạy hai lần** (mục 5.2). Bật log query Prisma (`new PrismaClient({ log: ['query'] })` trong [prisma.service.ts](../packages/nest-prisma/src/prisma.service.ts), chỉ trên máy bạn), gọi `GET /api/admin/stats` bằng token admin. Đếm số câu `SELECT … FROM "User"`. Tạm gắn lại `@UseGuards(JwtAuthGuard, RolesGuard)` cho route đó, đếm lại. Kết quả nên là 1 so với 2.

**A2. Audit lần bị từ chối** (mục 8.3). Đọc [auth-denied-audit.middleware.ts](../services/api-gateway/src/audit/auth-denied-audit.middleware.ts). Vì sao làm bằng middleware chứ không sửa `AllExceptionsFilter`? (Gợi ý: filter global tạo bằng `new` nên không inject được `AuditService`; middleware dạng class thì được.) Gọi `/api/auth/me` với `Authorization: Bearer abc`, rồi tìm bản ghi `auth.invalid_token` trong MongoDB:

```bash
docker exec edu-mongodb mongosh nihongo_audit --quiet --eval 'db.audit_logs.find({action:/^auth\./}).sort({createdAt:-1}).limit(3)'
```

**A3. `configureApp`** (mục 17.2). So [main.ts](../services/api-gateway/src/main.ts) với [configure-app.ts](../services/api-gateway/src/configure-app.ts). Vì sao Swagger và `enableShutdownHooks` vẫn nằm trong `main.ts`, không chuyển sang `configureApp`?

**A4. DTO nộp bài** (mục 7.3). Đọc [mock-exam.dto.ts](../services/api-gateway/src/http/dto/mock-exam.dto.ts) và test của nó. Gửi `{"answers":{"q1":{"$ne":""}}}` tới `POST /api/mock-exams/<examId>/submit` và giải thích vì sao trước đây body này lọt qua.

**Phần B: tự làm.**

**B1. Viết `@AdminOnly()`** bằng `applyDecorators(UseGuards(RolesGuard), Roles(Role.ADMIN), ApiBearerAuth())`, đặt trong `packages/nest-common/src/auth/`, export ở `index.ts`, thay cho một controller.
Kiểm: gọi bằng token USER thì 403, token ADMIN thì 200.

**B2. `PrismaService` đóng kết nối khi tắt.**
Thêm `implements OnModuleDestroy` và `await this.$disconnect()`.
Kiểm: viết unit test gọi `app.close()` trên một `TestingModule` có `PrismaService` mock, rồi kiểm `$disconnect` được gọi đúng một lần.

**B3. Kiểm biến môi trường khi khởi động.**
Thêm `validate` vào `ConfigModule.forRoot`: production thiếu `DATABASE_URL` hoặc `JWT_SECRET` thì báo rõ tên biến và dừng.

**B4. Thứ tự Throttler.**
Hiện ThrottlerGuard đứng sau JwtAuthGuard nên request thiếu token không bị đếm. Đảo thứ tự hai `APP_GUARD` rồi tự trả lời: có gì thay đổi với người dùng đã đăng nhập không, và với kẻ spam token rác thì sao?

---

### 20. Tự kiểm tra

Trả lời trước, rồi mở phần đáp án.

1. Guard ném `UnauthorizedException`. Một **interceptor** đo metric có ghi được lần 401 này không? Middleware nghe `finish` thì sao?
2. Tại sao `JwtStrategy.validate` lại tra DB, trong khi JWT đã có `sub`, `email`, `role`?
3. `@Public()` đặt ở controller, `@Roles(ADMIN)` đặt ở một method. Gọi method đó không có token thì sao?
4. Có `ResponseInterceptor` qua `useGlobalInterceptors` và `AuditInterceptor` qua `APP_INTERCEPTOR`. Lúc response đi ra, cái nào thấy giá trị **đã bọc** `{ success, data }`?
5. Vì sao `SlidingWindowRateLimitGuard` dùng `${now}-${Math.random()}` làm member?
6. Content-service trả 404 liên tục 20 lần. Circuit breaker có mở không?
7. Vì sao `bodyLimitMiddleware` là middleware mà không là guard?

<details>
<summary>Đáp án</summary>

1. Interceptor: **không**. Guard ném thì interceptor không chạy, kể cả phần trước handler. Middleware nghe `finish`: **có**, vì response 401 vẫn được gửi đi; đó là lý do repo đo metric bằng middleware (mục 8.2).
2. Để user bị xóa hoặc đổi role mất quyền ngay, không phải đợi token hết hạn (15 phút). Cái giá là 1 query mỗi request.
3. `JwtAuthGuard` dùng `getAllAndOverride([handler, class])`. Method không có `@Public` thì lấy của class (`true`), nên cho qua. Sau đó `RolesGuard` thấy `user` là `undefined`, trả `false`, client nhận **403**. Route được "mở" nhưng không ai dùng được. Đừng đặt `@Public()` ở class có route cần quyền.
4. Thứ tự vào là Audit rồi Response; chiều ra ngược lại là Response rồi Audit. Vậy **Audit** thấy giá trị đã bọc. Audit chỉ dùng `tap()` không đọc giá trị nên không ảnh hưởng.
5. Sorted set không chứa member trùng. Hai request cùng mili-giây sẽ ghi đè nhau và chỉ tính là một.
6. **Không.** `isServiceFailure` coi 4xx là "service vẫn sống" và ghi thành công.
7. Middleware chạy **trước** khi body được parse, nên chặn được theo `Content-Length` mà không đọc body vào RAM. Guard chạy sau khi body đã được đọc xong.

</details>

### Luyện phỏng vấn

Câu hỏi phỏng vấn kèm đáp án: NestJS, Kafka, PostgreSQL, thiết kế bảng trong [interview-nestjs-mqtt-db.md](./interview-nestjs-mqtt-db.md); câu hỏi Senior chung (race condition, thanh toán, system design) trong [interview-questions.md](./interview-questions.md).

<!-- nav:start -->

---

## Đi tiếp

Bạn đang ở **3. Backend (NestJS)** — bài 1/9.

- **Bài tiếp: [learn-rxjs.md](./learn-rxjs.md)** — RxJS từ Observable, operator, cancellation đến luồng chat thật

Mục lục toàn bộ tài liệu: [docs/README.md](./README.md)

<!-- nav:end -->
