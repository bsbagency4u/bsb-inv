"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { getClientServices } from "@/services";
import { getBusinessType, getBusinessTypeDefaults } from "@/config/business-types";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { normalizeError } from "@/lib/errors";

export function LoadBusinessDefaultsButton() {
  const { user, business } = useSession();
  const queryClient = useQueryClient();
  const { success: toastSuccess, info: toastInfo, error: toastError } = useToast();
  const [loading, setLoading] = React.useState(false);

  const typeDef = getBusinessType(business?.type);
  const defaults = getBusinessTypeDefaults(business?.type);
  const hasDefaults =
    defaults.units.length > 0 ||
    defaults.categories.length > 0 ||
    defaults.brands.length > 0 ||
    defaults.products.length > 0;

  if (!business || !user || !hasDefaults) return null;

  const handleLoad = async () => {
    setLoading(true);
    try {
      const result = await getClientServices().businesses.seedBusinessTypeDefaults(
        business.id,
        user.id,
        business.type
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["brands"] }),
        queryClient.invalidateQueries({ queryKey: ["categories"] }),
        queryClient.invalidateQueries({ queryKey: ["units"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["products-with-stock"] }),
      ]);
      const total =
        result.unitsCreated +
        result.categoriesCreated +
        result.brandsCreated +
        result.productsCreated;
      if (total === 0) {
        toastInfo(
          `${typeDef.label} defaults`,
          "All preset units, categories, brands, and starter products are already present."
        );
      } else {
        toastSuccess(
          `${typeDef.label} defaults loaded`,
          `Added ${result.unitsCreated} unit(s), ${result.categoriesCreated} category(ies), ${result.brandsCreated} brand(s), and ${result.productsCreated} product(s).`
        );
      }
    } catch (err) {
      toastError("Could not load defaults", normalizeError(err).userMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button variant="outline" onClick={handleLoad} disabled={loading}>
      <Sparkles className="size-4" />
      {loading ? "Loading…" : `Load ${typeDef.label} defaults`}
    </Button>
  );
}
