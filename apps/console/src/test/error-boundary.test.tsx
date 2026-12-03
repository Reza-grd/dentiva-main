import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ErrorBoundary } from "@/components/ErrorBoundary";

function Boom(): never {
  throw new Error("Simulasi gagal render");
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ErrorBoundary", () => {
  it("merender children secara normal jika tidak ada error", () => {
    render(
      <ErrorBoundary>
        <p>Konten normal</p>
      </ErrorBoundary>,
    );

    expect(screen.getByText("Konten normal")).toBeInTheDocument();
  });

  it("menangkap error komponen anak dan menampilkan pesan ramah serta tombol Muat Ulang", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const onReload = vi.fn();

    render(
      <ErrorBoundary onReload={onReload}>
        <Boom />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/Terjadi kesalahan pada halaman/i)).toBeInTheDocument();

    const reloadButton = screen.getByRole("button", { name: /Muat Ulang/i });
    expect(reloadButton).toBeInTheDocument();

    fireEvent.click(reloadButton);
    expect(onReload).toHaveBeenCalledTimes(1);
  });
});
