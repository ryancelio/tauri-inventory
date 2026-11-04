import { Filter, X } from "lucide-react";
import {
  IAtributo,
  IGrupo,
  ILoja,
  MercadoriaKeyListing,
} from "@tauri-inventory/types";
import CaracteristicasFilter from "./CaracteristicasFilter";
import { RefObject, useEffect, useMemo, useRef } from "react";
import { motion } from "motion/react";
import { useSearchParams } from "react-router";
import GrupoCatDropdown from "../../MercadoriaEdit/FormComponents/BASE-UI/AutoCompleteDropdown/GrupoCatAutoComplete";
import EstoqueCheckboxGroup from "./EstoqueCheckboxGroup";
import type { EstoqueFormDefaults } from "../mercFilterParams";
import MercadoriaKeySelect from "../../MercadoriaEdit/FormComponents/BASE-UI/AutoCompleteDropdown/MercadoriaKeySelect";

export default function FormDrawer({
  isDrawerOpen,
  setIsDrawerOpen,
  formVersion,
  lojas,
  grupos,
  submitForm,
  atributos,
  caracteristicasRef,
  estoqueDefaults,
  initialCaracteristicas,
  keyMercadoria,
}: {
  isDrawerOpen: boolean;
  setIsDrawerOpen: (val: boolean) => void;
  /** Muda quando os inputs precisam ser re-semeados a partir da URL. */
  formVersion: number;
  lojas: ILoja[];
  grupos: IGrupo[];
  submitForm: (delay?: number) => void;
  atributos: IAtributo[];
  caracteristicasRef: RefObject<any>;
  estoqueDefaults: EstoqueFormDefaults;
  initialCaracteristicas?: Record<string, any>;
  /** Mercadoria resolvida a partir de `?key=` no loader. */
  keyMercadoria: MercadoriaKeyListing | null;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);

  const [searchParams] = useSearchParams();

  const { defaultGrupo, defaultCategoria } = useMemo(() => {
    const grupoId = searchParams.get("grupoId");
    const categoriaId = searchParams.get("categoriaId");

    const categoria = categoriaId
      ? grupos
          .flatMap((grupo) => grupo.categorias)
          .find((item) => String(item.id) === categoriaId)
      : undefined;

    const grupo =
      grupos.find((item) => String(item.id) === grupoId) ??
      (categoria
        ? grupos.find((item) =>
            item.categorias.some(
              (categoriaDoGrupo) => categoriaDoGrupo.id === categoria.id,
            ),
          )
        : undefined);

    return { defaultGrupo: grupo, defaultCategoria: categoria };
  }, [grupos, searchParams]);

  // `MercadoriaKeySelect` é não-controlado (como os demais inputs do drawer):
  // o item inicial vem da URL e é reaplicado quando o `formVersion` muda.
  // O loader já resolveu a descrição, então não há flash nem corrida com a
  // montagem do componente. Se a busca falhar (ex.: offline), o número da key
  // continua servindo de fallback.
  const defaultKeyItem = useMemo(() => {
    if (keyMercadoria) return keyMercadoria;

    const key = searchParams.get("key");
    const numericKey = Number(key);
    if (!key || !Number.isFinite(numericKey)) return null;

    return { id: numericKey, key: numericKey, descricao: key };
  }, [keyMercadoria, searchParams]);

  useEffect(() => {
    wrapperRef.current?.focus();
  }, [wrapperRef]);
  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{
          opacity: isDrawerOpen ? 1 : 0,
        }}
        className={`fixed inset-0 z-80 bg-black/40 ${!isDrawerOpen && "pointer-events-none"}`}
        onClick={() => setIsDrawerOpen(false)}
      />
      <motion.div
        ref={wrapperRef}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            setIsDrawerOpen(false);
          }
        }}
        initial={{ translateX: "100%" }}
        animate={{ translateX: isDrawerOpen ? 0 : "100%" }}
        transition={{ duration: 0.3, ease: "circOut" }}
        className={`fixed top-0 right-0 z-90 flex h-full w-full flex-col bg-white pt-8 shadow-2xl sm:w-100`}
      >
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50/50 p-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-gray-800">
            <Filter size={20} className="text-blue-500" />
            Filtros Avançados
          </h2>
          <button
            type="button"
            onClick={() => setIsDrawerOpen(false)}
            className="rounded-full p-2 text-gray-500 transition-colors hover:bg-gray-200"
          >
            <X size={20} />
          </button>
        </div>

        <div className="custom-scrollbar flex flex-1 flex-col gap-6 overflow-y-auto p-5">
          <div autoFocus>
            <GrupoCatDropdown
              form="merc-list-form"
              key={formVersion}
              grupos={grupos}
              defaultGrupo={defaultGrupo}
              defaultCat={defaultCategoria}
              onChangeValue={() => submitForm(0)}
              textSize="small"
            />
          </div>

          <MercadoriaKeySelect
            key={formVersion}
            label="Key"
            form="merc-list-form"
            name="key"
            onlyKeyValue
            defaultSelectedItem={defaultKeyItem}
            onValueChange={() => submitForm(0)}
          />

          <div className="flex w-full cursor-default flex-col gap-2">
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              Estoque
            </label>
            <div className="flex w-full flex-col overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
              <EstoqueCheckboxGroup
                form="merc-list-form"
                key={formVersion}
                lojas={lojas}
                defaults={estoqueDefaults}
                // Com delay: o grupo agora também tem campo numérico, e sem
                // debounce cada tecla dispararia uma consulta.
                submitForm={submitForm}
              />
            </div>
          </div>

          <div className="w-full border-t border-gray-100 pt-1">
            <CaracteristicasFilter
              key={formVersion}
              atributos={atributos || []}
              initialCaracteristicas={initialCaracteristicas}
              onChange={(obj: Record<string, any>) => {
                caracteristicasRef.current = obj;
                submitForm();
              }}
            />
          </div>
        </div>

        <div className="flex flex-col border-t border-gray-100 bg-gray-50 p-4">
          <button
            type="button"
            onClick={() => {
              setIsDrawerOpen(false);
              submitForm(0);
            }}
            className="w-full rounded-lg bg-blue-600 py-2.5 font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
          >
            Aplicar e Fechar
          </button>
        </div>
      </motion.div>
    </>
  );
}
