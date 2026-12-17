"use client";

import * as React from "react";
import { z } from "zod";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";
import { partySchema, type PartyValues } from "@/lib/validation/schemas";
import {
  GST_PARTY_REGISTRATION_TYPES,
  GST_PARTY_REGISTRATION_TYPE_LABELS,
  normalizeGstPartyRegistrationType,
} from "@/lib/gst";
import {
  ACCOUNT_GROUP_LABELS,
  composePartyNotes,
  defaultAccountGroupForParty,
  extractPartyCompliance,
  type AccountGroup,
} from "@/lib/pharmacy-compliance";
import type { Customer, Supplier } from "@/types/domain";

function toFormValues(
  party: Customer | Supplier | null | undefined,
  partyType: "customer" | "supplier"
): PartyValues {
  const compliance = extractPartyCompliance(party?.notes, partyType);
  return {
    name: party?.name ?? "",
    phone: party?.phone ?? "",
    email: party?.email ?? "",
    gstin: party?.gstin ?? "",
    pan: party?.pan ?? "",
    gstRegistrationType: party?.gstRegistrationType ?? "unregistered",
    placeOfSupplyState: party && "placeOfSupplyState" in party ? (party.placeOfSupplyState ?? "") : "",
    customerType: party && "customerType" in party ? party.customerType : "regular",
    creditLimit: party && "creditLimit" in party ? (party.creditLimit ?? undefined) : undefined,
    address: party?.address ?? "",
    city: party?.city ?? "",
    state: party?.state ?? "",
    pincode: party?.pincode ?? "",
    country: party?.country ?? "",
    paymentTerms: party && "paymentTerms" in party ? (party.paymentTerms ?? "") : "",
    notes: compliance.cleanNotes,
    openingBalance: party?.openingBalance ?? 0,
  };
}

export function PartyForm({
  party,
  partyType,
  onSubmit,
  submitLabel = "Save",
}: {
  party?: Customer | Supplier | null;
  partyType: "customer" | "supplier";
  onSubmit: (values: PartyValues) => Promise<void>;
  submitLabel?: string;
}) {
  const initialCompliance = React.useMemo(
    () => extractPartyCompliance(party?.notes, partyType),
    [party?.notes, partyType]
  );
  const [dl1, setDl1] = React.useState(initialCompliance.dl1);
  const [dl2, setDl2] = React.useState(initialCompliance.dl2);
  const [accountGroup, setAccountGroup] = React.useState<AccountGroup>(
    initialCompliance.accountGroup ?? defaultAccountGroupForParty(partyType)
  );

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof partySchema>, unknown, z.output<typeof partySchema>>({
    resolver: zodResolver(partySchema),
    defaultValues: toFormValues(party, partyType),
  });

  const handleFormSubmit = async (values: PartyValues) => {
    const mergedNotes = composePartyNotes({
      dl1,
      dl2,
      accountGroup,
      notes: values.notes,
    });
    await onSubmit({ ...values, notes: mergedNotes ?? "" });
  };

  const gstRegistrationType = normalizeGstPartyRegistrationType(
    useWatch({ control, name: "gstRegistrationType" })
  );

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4" noValidate>
      <Field label="Name" htmlFor={`${partyType}-name`} required error={errors.name?.message}>
        <Input
          id={`${partyType}-name`}
          placeholder="Full name or business name"
          invalid={Boolean(errors.name)}
          {...register("name")}
        />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Phone" htmlFor={`${partyType}-phone`} error={errors.phone?.message}>
          <Input id={`${partyType}-phone`} placeholder="+91…" {...register("phone")} />
        </Field>
        <Field label="Email" htmlFor={`${partyType}-email`} error={errors.email?.message}>
          <Input id={`${partyType}-email`} type="email" placeholder="name@example.com" {...register("email")} />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label="GST registration"
          htmlFor={`${partyType}-gst-type`}
          hint="Used for place of supply and B2B labelling. The supplier's own registration still decides whether tax is charged."
        >
          <Select
            id={`${partyType}-gst-type`}
            value={gstRegistrationType}
            onChange={(event) =>
              setValue(
                "gstRegistrationType",
                normalizeGstPartyRegistrationType(event.target.value)
              )
            }
          >
            {GST_PARTY_REGISTRATION_TYPES.map((type) => (
              <option key={type} value={type}>
                {GST_PARTY_REGISTRATION_TYPE_LABELS[type]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="GSTIN" htmlFor={`${partyType}-gstin`} error={errors.gstin?.message}>
          <Input id={`${partyType}-gstin`} placeholder="22AAAAA0000A1Z5" {...register("gstin")} />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="PAN" htmlFor={`${partyType}-pan`} error={errors.pan?.message}>
          <Input id={`${partyType}-pan`} placeholder="ABCDE1234F" {...register("pan")} />
        </Field>
        <Field
          label="Place of supply state"
          htmlFor={`${partyType}-pos`}
          hint="Defaults to the billing state when left blank."
          error={errors.placeOfSupplyState?.message}
        >
          <Input
            id={`${partyType}-pos`}
            placeholder="e.g. Maharashtra"
            maxLength={80}
            {...register("placeOfSupplyState")}
          />
        </Field>
      </div>

      {partyType === "customer" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Customer type" htmlFor="customer-type">
            <Select
              id="customer-type"
              defaultValue={party && "customerType" in party ? party.customerType : "regular"}
              onChange={(event) => setValue("customerType", event.target.value as "walkin" | "regular" | "business")}
            >
              <option value="walkin">Walk-in</option>
              <option value="regular">Regular</option>
              <option value="business">Business</option>
            </Select>
          </Field>
          <Field label="Credit limit" htmlFor="customer-credit" error={errors.creditLimit?.message}>
            <Input
              id="customer-credit"
              type="number"
              step="0.01"
              min={0}
              defaultValue={party && "creditLimit" in party ? (party.creditLimit ?? "") : ""}
              {...register("creditLimit")}
            />
          </Field>
        </div>
      ) : null}

      <Field label="Address" htmlFor={`${partyType}-address`} error={errors.address?.message}>
        <Textarea id={`${partyType}-address`} placeholder="Street, area, landmark" {...register("address")} />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="City" htmlFor={`${partyType}-city`} error={errors.city?.message}>
          <Input id={`${partyType}-city`} {...register("city")} />
        </Field>
        <Field label="State" htmlFor={`${partyType}-state`} error={errors.state?.message}>
          <Input id={`${partyType}-state`} {...register("state")} />
        </Field>
        <Field label="Pincode" htmlFor={`${partyType}-pincode`} error={errors.pincode?.message}>
          <Input id={`${partyType}-pincode`} {...register("pincode")} />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Country" htmlFor={`${partyType}-country`} error={errors.country?.message}>
          <Input id={`${partyType}-country`} placeholder="India" {...register("country")} />
        </Field>
        {partyType === "supplier" ? (
          <Field label="Payment terms" htmlFor="supplier-terms" error={errors.paymentTerms?.message}>
            <Input
              id="supplier-terms"
              placeholder="e.g. Net 30"
              {...register("paymentTerms")}
            />
          </Field>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Account group" htmlFor={`${partyType}-account-group`}>
          <Select
            id={`${partyType}-account-group`}
            value={accountGroup}
            onChange={(event) => setAccountGroup(event.target.value as AccountGroup)}
          >
            <option value="sundry_creditor">{ACCOUNT_GROUP_LABELS.sundry_creditor}</option>
            <option value="sundry_debtor">{ACCOUNT_GROUP_LABELS.sundry_debtor}</option>
          </Select>
        </Field>
        {partyType === "customer" ? (
          <Field label="Supply / Customer type (B2B / B2C)" htmlFor="customer-type">
            <Select id="customer-type" {...register("customerType")}>
              <option value="business">B2B (Business / Pharmacy / Clinic)</option>
              <option value="regular">B2C (Regular Retail Patient)</option>
              <option value="walkin">B2C (Walk-in)</option>
            </Select>
          </Field>
        ) : (
          <Field label="Payment terms" htmlFor="supplier-terms" error={errors.paymentTerms?.message}>
            <Input
              id="supplier-terms"
              placeholder="e.g. Net 30"
              {...register("paymentTerms")}
            />
          </Field>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Drug License 1 (DL1)" htmlFor={`${partyType}-dl1`}>
          <Input
            id={`${partyType}-dl1`}
            value={dl1}
            onChange={(event) => setDl1(event.target.value)}
            placeholder="e.g. DL-20B-12345"
          />
        </Field>
        <Field label="Drug License 2 (DL2)" htmlFor={`${partyType}-dl2`}>
          <Input
            id={`${partyType}-dl2`}
            value={dl2}
            onChange={(event) => setDl2(event.target.value)}
            placeholder="e.g. DL-21B-67890"
          />
        </Field>
      </div>

      <Field label="Notes" htmlFor={`${partyType}-notes`} error={errors.notes?.message}>
        <Input id={`${partyType}-notes`} placeholder="Optional notes" {...register("notes")} />
      </Field>

      <Field
        label="Opening balance"
        htmlFor={`${partyType}-balance`}
        hint={
          partyType === "customer"
            ? "Amount this customer owes you from before."
            : "Amount you owe this supplier from before."
        }
        error={errors.openingBalance?.message}
      >
        <Input
          id={`${partyType}-balance`}
          type="number"
          step="0.01"
          min={0}
          defaultValue={party?.openingBalance ?? 0}
          {...register("openingBalance")}
        />
      </Field>

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button type="submit" loading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
