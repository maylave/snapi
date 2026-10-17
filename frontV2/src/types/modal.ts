export interface ModalOptions {
	/** Свой id. Если модалка с таким id уже открыта, она будет заменена */
	id?: string
	label: string
	conditionModal?: boolean
	closeOnEsc?: boolean
}
