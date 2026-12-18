import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from "@nestjs/common";
import {
  DigitalStoreService,
  type DigitalProductInput,
} from "../store/digital-store.service";

@Controller("api/store")
export class InternalStoreController {
  constructor(private readonly store: DigitalStoreService) {}

  private body<T>(body: unknown): T {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new BadRequestException("Request body must be an object");
    }
    return body as T;
  }

  private userId(headers: Record<string, string | undefined>): number {
    const id = Number(headers["x-user-id"]);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new BadRequestException("Missing internal user context");
    }
    return id;
  }

  private admin(headers: Record<string, string | undefined>): void {
    this.userId(headers);
    if (headers["x-user-role"] !== "ADMIN") {
      throw new ForbiddenException("Admin role required");
    }
  }

  @Get("products")
  listProducts() {
    return this.store.listProducts();
  }

  @Get("me/library")
  listLibrary(@Headers() headers: Record<string, string | undefined>) {
    return this.store.listLibrary(this.userId(headers));
  }

  @Get("me/orders")
  listOrders(@Headers() headers: Record<string, string | undefined>) {
    return this.store.listOrders(this.userId(headers));
  }

  @Post("checkout")
  createCheckout(
    @Headers() headers: Record<string, string | undefined>,
    @Body() body: unknown
  ) {
    return this.store.createCheckout(this.userId(headers), this.body(body));
  }

  @Post("orders/:id/confirm")
  confirmCheckout(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) orderId: number
  ) {
    return this.store.confirmCheckout(this.userId(headers), orderId);
  }

  @Get("admin/products")
  listAdminProducts(@Headers() headers: Record<string, string | undefined>) {
    this.admin(headers);
    return this.store.listAdminProducts();
  }

  @Post("admin/products")
  createProduct(
    @Headers() headers: Record<string, string | undefined>,
    @Body() body: unknown
  ) {
    this.admin(headers);
    return this.store.createProduct(
      this.body<Partial<DigitalProductInput>>(body)
    );
  }

  @Patch("admin/products/:id")
  updateProduct(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
    @Body() body: unknown
  ) {
    this.admin(headers);
    return this.store.updateProduct(
      id,
      this.body<Partial<DigitalProductInput>>(body)
    );
  }

  @Patch("admin/products/:id/stock")
  adjustInventory(
    @Headers() headers: Record<string, string | undefined>,
    @Param("id", ParseIntPipe) id: number,
    @Body() body: unknown
  ) {
    this.admin(headers);
    const payload = this.body<{ delta?: unknown }>(body);
    if (typeof payload.delta !== "number") {
      throw new BadRequestException("Thay đổi tồn kho không hợp lệ");
    }
    return this.store.adjustInventory(id, payload.delta);
  }

  @Get("admin/users/:userId/entitlements")
  listUserEntitlements(
    @Headers() headers: Record<string, string | undefined>,
    @Param("userId", ParseIntPipe) userId: number
  ) {
    this.admin(headers);
    return this.store.listUserEntitlementsForAdmin(userId);
  }

  @Post("admin/users/:userId/entitlements")
  grantUserEntitlement(
    @Headers() headers: Record<string, string | undefined>,
    @Param("userId", ParseIntPipe) userId: number,
    @Body() body: unknown
  ) {
    this.admin(headers);
    const payload = this.body<{ productId?: unknown }>(body);
    if (!Number.isSafeInteger(payload.productId) || Number(payload.productId) <= 0) {
      throw new BadRequestException("Sản phẩm không hợp lệ");
    }
    return this.store.adminGrantProduct(userId, Number(payload.productId));
  }

  @Post("admin/users/:userId/entitlements/:productId/revoke")
  revokeUserEntitlement(
    @Headers() headers: Record<string, string | undefined>,
    @Param("userId", ParseIntPipe) userId: number,
    @Param("productId", ParseIntPipe) productId: number
  ) {
    this.admin(headers);
    return this.store.adminRevokeProduct(userId, productId);
  }
}
