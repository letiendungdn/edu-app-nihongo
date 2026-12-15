import Link from "next/link";

export default function ContentAccessNotice({ message }: { message: string }) {
  return (
    <div className="empty-state" role="status">
      <p>{message}</p>
      <div>
        <Link className="btn btn-primary" href="/pricing">
          Xem các gói học
        </Link>{" "}
        <Link className="btn btn-outline" href="/shop">
          Mua sách
        </Link>
      </div>
    </div>
  );
}
