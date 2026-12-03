type Matrix = (number | null)[][];
type QRVersion = { version: number; data: number; ecc: number; remainder: number };
type QRCode = { matrix: Matrix; reserved: boolean[][]; version: number; size: number; mask: number; text: string };
type Gradient = { enabled: boolean; type: string; colors: string[]; angle: number };
type QRSettings = {
  version: number | null;
  canvas?: HTMLCanvasElement | string;
  cellSize: number;
  padding: number;
  color: string;
  background: string;
  shape: string;
  radius: number;
  finderColor: string | null;
  finderRadius: number;
  gradient: Gradient;
};
type QROptions = Partial<Omit<QRSettings, "gradient">> & { gradient?: Partial<Gradient> };


export class SnapiQR {

	// =====================================
	// КОНФИГУРАЦИЯ ВЕРСИЙ
	// =====================================

	static versions = [
		{ version: 1, data: 19, ecc: 7, remainder: 0 },
		{ version: 2, data: 34, ecc: 10, remainder: 7 },
		{ version: 3, data: 55, ecc: 15, remainder: 7 },
		{ version: 4, data: 80, ecc: 20, remainder: 7 },
		{ version: 5, data: 108, ecc: 26, remainder: 7 }
	];


	// =====================================
	// НАСТРОЙКИ ПО УМОЛЧАНИЮ
	// =====================================

	static defaults: QRSettings = {
		version: null,

		cellSize: 10,
		padding: 4,

		color: "#000000",
		background: "#ffffff",

		shape: "square",
		radius: 0.3,

		finderColor: null,
		finderRadius: 0,

		gradient: {
			enabled: false,
			type: "linear",
			colors: ["#000000", "#2563eb"],
			angle: 45
		}
	};


	// =====================================
	// ВЫБОР ВЕРСИИ
	// =====================================

	static selectVersion(text: string, version: number | null = null) {

		const bytes = new TextEncoder().encode(text)

		const useECI = bytes.some(byte => byte > 127)

		const required =
			bytes.length + (useECI ? 3 : 2)

		const config = version === null
			? this.versions.find(v => v.data >= required)
			: this.versions.find(v => v.version === version)

		if (!config) {
			throw new Error(
				"Версия не поддерживается или слишком много данных"
			)
		}

		if (required > config.data) {
			throw new Error(
				"Данные не помещаются в выбранную версию"
			)
		}

		return config
	}


	// =====================================
	// СОЗДАНИЕ МАТРИЦЫ
	// =====================================

	static createMatrix(size: number): Matrix {

		return Array.from(
			{ length: size },
			() => Array(size).fill(null)
		)
	}


	// =====================================
	// ПОИСКОВЫЕ КВАДРАТЫ
	// =====================================

	static drawSquare(matrix: Matrix, x: number, y: number) {

		const size = matrix.length

		for (let row = -1; row <= 7; row++) {
			for (let col = -1; col <= 7; col++) {

				const px = x + col
				const py = y + row

				if (
					px < 0 || px >= size ||
					py < 0 || py >= size
				) continue

				const distance = Math.max(
					Math.abs(col - 3),
					Math.abs(row - 3)
				)

				matrix[py][px] =
					distance === 3 || distance <= 1
						? 1 : 0
			}
		}
	}


	// =====================================
	// СИНХРОНИЗАЦИЯ
	// =====================================

	static drawTimingPatterns(matrix: Matrix) {

		const size = matrix.length

		for (let i = 8; i < size - 8; i++) {

			matrix[6][i] = i % 2 === 0 ? 1 : 0
			matrix[i][6] = i % 2 === 0 ? 1 : 0
		}
	}


	// =====================================
	// ВЫРАВНИВАЮЩИЙ МАРКЕР
	// =====================================

	static drawAlignmentPattern(matrix: Matrix, x: number, y: number) {

		for (let row = -2; row <= 2; row++) {
			for (let col = -2; col <= 2; col++) {

				const distance = Math.max(
					Math.abs(row),
					Math.abs(col)
				)

				matrix[y + row][x + col] =
					distance === 2 || distance === 0
						? 1 : 0
			}
		}
	}


	// =====================================
	// ИНФОРМАЦИЯ О ФОРМАТЕ
	// =====================================

	static writeFormat(matrix: Matrix, mask: number) {

		const size = matrix.length

		// Уровень коррекции L

		const data = (1 << 3) | mask

		let remainder = data

		for (let i = 0; i < 10; i++) {

			remainder =
				(remainder << 1) ^
				(((remainder >> 9) & 1) * 0x537)
		}

		const bits =
			((data << 10) | remainder) ^ 0x5412

		const getBit = (i: number) => (bits >> i) & 1

		// Первая копия

		for (let i = 0; i <= 5; i++) {
			matrix[i][8] = getBit(i)
		}

		matrix[7][8] = getBit(6)
		matrix[8][8] = getBit(7)
		matrix[8][7] = getBit(8)

		for (let i = 9; i < 15; i++) {
			matrix[8][14 - i] = getBit(i)
		}

		// Вторая копия

		for (let i = 0; i < 8; i++) {
			matrix[8][size - 1 - i] = getBit(i)
		}

		for (let i = 8; i < 15; i++) {
			matrix[size - 15 + i][8] = getBit(i)
		}

		// Обязательный тёмный модуль

		matrix[size - 8][8] = 1
	}


	// =====================================
	// КОДИРОВАНИЕ ТЕКСТА
	// =====================================

	static encodeText(text: string, config: QRVersion) {

		const bytes = new TextEncoder().encode(text)

		const capacity = config.data * 8

		const useECI = bytes.some(byte => byte > 127)

		let bits = ""

		function append(value: number, length: number) {

			bits += value
				.toString(2)
				.padStart(length, "0")
		}

		// UTF-8 ECI

		if (useECI) {
			append(0b0111, 4)
			append(26, 8)
		}

		// Byte Mode

		append(0b0100, 4)

		// Количество байтов

		append(bytes.length, 8)

		// Данные

		for (const byte of bytes) {
			append(byte, 8)
		}

		if (bits.length > capacity) {
			throw new Error("Слишком много данных")
		}

		// Терминатор

		bits += "0".repeat(
			Math.min(4, capacity - bits.length)
		)

		// Выравнивание

		while (bits.length % 8 !== 0) {
			bits += "0"
		}

		// Заполнение

		let index = 0

		while (bits.length < capacity) {

			append(
				index++ % 2 === 0 ? 236 : 17,
				8
			)
		}

		return (bits.match(/.{8}/g) ?? [])
			.map(byte => parseInt(byte, 2))
	}


	// =====================================
	// ПОЛЕ ГАЛУА GF(256)
	// =====================================

	static gfMultiply(a: number, b: number) {

		let result = 0

		while (b > 0) {

			if (b & 1) {
				result ^= a
			}

			a <<= 1

			if (a & 0x100) {
				a ^= 0x11D
			}

			b >>= 1
		}

		return result
	}


	// =====================================
	// ГЕНЕРИРУЮЩИЙ ПОЛИНОМ
	// =====================================

	static createGenerator(degree: number) {

		let polynomial = [1]
		let root = 1

		for (let i = 0; i < degree; i++) {

			const next = Array(
				polynomial.length + 1
			).fill(0)

			for (let j = 0; j < polynomial.length; j++) {

				next[j] ^= polynomial[j]

				next[j + 1] ^=
					this.gfMultiply(polynomial[j], root)
			}

			polynomial = next

			root = this.gfMultiply(root, 2)
		}

		return polynomial
	}


	// =====================================
	// REED-SOLOMON
	// =====================================

	static reedSolomon(data: number[], degree: number) {

		const generator =
			this.createGenerator(degree)

		const result = [
			...data,
			...Array(degree).fill(0)
		]

		for (let i = 0; i < data.length; i++) {

			const factor = result[i]

			if (factor === 0) continue

			for (let j = 0; j < generator.length; j++) {

				result[i + j] ^=
					this.gfMultiply(
						generator[j],
						factor
					)
			}
		}

		return result.slice(-degree)
	}


	// =====================================
	// ЗАПИСЬ ДАННЫХ
	// =====================================

	static writeData(matrix: Matrix, bits: string) {

		const size = matrix.length

		const freeCells = matrix
			.flat()
			.filter(value => value === null)
			.length

		if (freeCells !== bits.length) {

			throw new Error(
				`Свободных клеток: ${freeCells}, ` +
				`битов: ${bits.length}`
			)
		}

		let index = 0
		let upward = true

		for (let col = size - 1; col > 0; col -= 2) {

			if (col === 6) col--

			for (let i = 0; i < size; i++) {

				const row = upward
					? size - 1 - i
					: i

				for (let j = 0; j < 2; j++) {

					const x = col - j

					if (matrix[row][x] === null) {

						matrix[row][x] =
							Number(bits[index++])
					}
				}
			}

			upward = !upward
		}

		if (index !== bits.length) {
			throw new Error("Ошибка записи данных")
		}
	}


	// =====================================
	// МАСКИ
	// =====================================

	static getMask(mask: number, x: number, y: number) {

		switch (mask) {

			case 0:
				return (x + y) % 2 === 0

			case 1:
				return y % 2 === 0

			case 2:
				return x % 3 === 0

			case 3:
				return (x + y) % 3 === 0

			case 4:
				return (
					Math.floor(y / 2) +
					Math.floor(x / 3)
				) % 2 === 0

			case 5:
				return (
					(x * y) % 2 +
					(x * y) % 3
				) === 0

			case 6:
				return (
					(x * y) % 2 +
					(x * y) % 3
				) % 2 === 0

			case 7:
				return (
					(x + y) % 2 +
					(x * y) % 3
				) % 2 === 0
		}

		throw new Error("Неизвестная маска")
	}


	// =====================================
	// ПРИМЕНЕНИЕ МАСКИ
	// =====================================

	static applyMask(matrix: Matrix, reserved: boolean[][], mask: number) {

		const size = matrix.length

		for (let y = 0; y < size; y++) {
			for (let x = 0; x < size; x++) {

				if (reserved[y][x]) continue

				if (this.getMask(mask, x, y)) {
					matrix[y][x] = (matrix[y][x] ?? 0) ^ 1
				}
			}
		}
	}


	// =====================================
	// ОЦЕНКА МАСКИ
	// =====================================

	static calculatePenalty(matrix: Matrix) {

		const size = matrix.length

		let penalty = 0
		let darkCount = 0

		function checkLine(line: (number | null)[]) {

			let score = 0
			let count = 1

			for (let i = 1; i < line.length; i++) {

				if (line[i] === line[i - 1]) {

					count++

				} else {

					if (count >= 5) {
						score += count - 2
					}

					count = 1
				}
			}

			if (count >= 5) {
				score += count - 2
			}

			const str = "0000" + line.join("") + "0000"

			for (let i = 0; i <= str.length - 11; i++) {

				const part = str.slice(i, i + 11)

				if (
					part === "10111010000" ||
					part === "00001011101"
				) {
					score += 40
				}
			}

			return score
		}

		for (let i = 0; i < size; i++) {

			penalty += checkLine(matrix[i])

			penalty += checkLine(
				matrix.map(row => row[i])
			)
		}

		for (let y = 0; y < size; y++) {
			for (let x = 0; x < size; x++) {

				const value = matrix[y][x]

				if (value === 1) {
					darkCount++
				}

				if (
					x >= size - 1 ||
					y >= size - 1
				) continue

				if (
					value === matrix[y][x + 1] &&
					value === matrix[y + 1][x] &&
					value === matrix[y + 1][x + 1]
				) {
					penalty += 3
				}
			}
		}

		const percent =
			darkCount / (size * size) * 100

		penalty += Math.floor(
			Math.abs(percent - 50) / 5
		) * 10

		return penalty
	}


	// =====================================
	// ГЕНЕРАЦИЯ QR
	// =====================================

	static generate(input: unknown, version: number | null = null): QRCode {

		const text = typeof input === "string"
			? input
			: JSON.stringify(input)

		if (typeof text !== "string") {
			throw new Error("Некорректные данные")
		}

		const config =
			this.selectVersion(text, version)

		const size = 17 + config.version * 4

		const matrix = this.createMatrix(size)

		this.drawSquare(matrix, 0, 0)
		this.drawSquare(matrix, size - 7, 0)
		this.drawSquare(matrix, 0, size - 7)

		this.drawTimingPatterns(matrix)

		if (config.version >= 2) {

			this.drawAlignmentPattern(
				matrix,
				size - 7,
				size - 7
			)
		}

		this.writeFormat(matrix, 0)

		const reserved = matrix.map(
			row => row.map(value => value !== null)
		)

		const data = this.encodeText(text, config)

		const ecc = this.reedSolomon(
			data,
			config.ecc
		)

		const bits = [...data, ...ecc]
			.map(byte =>
				byte.toString(2).padStart(8, "0")
			)
			.join("") +
			"0".repeat(config.remainder)

		this.writeData(matrix, bits)

		let bestMatrix = matrix
		let bestPenalty = Infinity
		let bestMask = 0

		for (let mask = 0; mask < 8; mask++) {

			const candidate = matrix.map(
				row => [...row]
			)

			this.applyMask(
				candidate,
				reserved,
				mask
			)

			this.writeFormat(candidate, mask)

			const penalty =
				this.calculatePenalty(candidate)

			if (penalty < bestPenalty) {

				bestPenalty = penalty
				bestMatrix = candidate
				bestMask = mask
			}
		}

		return {
			matrix: bestMatrix,
			reserved,
			version: config.version,
			size,
			mask: bestMask,
			text
		}
	}


	// =====================================
	// ОБЪЕДИНЕНИЕ НАСТРОЕК
	// =====================================

	static getSettings(options: QROptions = {}): QRSettings {

		return {
			...this.defaults,
			...options,

			gradient: {
				...this.defaults.gradient,
				...options.gradient
			}
		}
	}


	// =====================================
	// ОТРИСОВКА QR-КОДА
	// =====================================

	static render(qr: QRCode, canvas: HTMLCanvasElement | string | null, options: QROptions = {}) {

		const settings = this.getSettings(options)

		if (typeof canvas === "string") {
			canvas = document.querySelector<HTMLCanvasElement>(canvas)
		}

		if (!canvas || !canvas.getContext) {
			throw new Error("Canvas не найден")
		}

		const context = canvas.getContext("2d")

		if (!context) {
			throw new Error("Canvas 2D недоступен")
		}

		const ctx: CanvasRenderingContext2D = context

		const { matrix, reserved, size } = qr

		const cell = settings.cellSize

		if (!Number.isInteger(cell) || cell < 1) {
			throw new Error("Некорректный cellSize")
		}

		const padding = Math.max(
			4,
			Math.ceil(settings.padding)
		)

		const offset = padding * cell
		const qrSize = size * cell

		canvas.width = qrSize + offset * 2
		canvas.height = canvas.width

		ctx.imageSmoothingEnabled = false


		// ---------------------------------
		// ФОН
		// ---------------------------------

		ctx.fillStyle = settings.background

		ctx.fillRect(
			0, 0,
			canvas.width,
			canvas.height
		)


		// ---------------------------------
		// ГРАДИЕНТ
		// ---------------------------------

		function createGradient() {

			const config = settings.gradient

			if (!config.enabled) {
				return settings.color
			}

			const colors = config.colors

			if (colors.length < 2) {
				return colors[0] || settings.color
			}

			const center = offset + qrSize / 2

			let gradient

			if (config.type === "radial") {

				gradient = ctx.createRadialGradient(
					center,
					center,
					0,
					center,
					center,
					qrSize / Math.sqrt(2)
				)

			} else {

				const angle =
					config.angle * Math.PI / 180

				const dx = Math.cos(angle)
				const dy = Math.sin(angle)

				const distance = qrSize / 2 *
					(Math.abs(dx) + Math.abs(dy))

				gradient = ctx.createLinearGradient(
					center - dx * distance,
					center - dy * distance,
					center + dx * distance,
					center + dy * distance
				)
			}

			colors.forEach((color, index) => {

				gradient.addColorStop(
					index / (colors.length - 1),
					color
				)
			})

			return gradient
		}

		const fill = createGradient()


		// ---------------------------------
		// ЗАКРУГЛЁННЫЙ ПРЯМОУГОЛЬНИК
		// ---------------------------------

		function roundedRect(x: number, y: number, w: number, h: number, radius: number) {

			const r = Math.max(
				0,
				Math.min(radius, w / 2, h / 2)
			)

			ctx.beginPath()

			ctx.roundRect(x, y, w, h, r)

			ctx.fill()
		}


		// ---------------------------------
		// ФОРМА МОДУЛЕЙ
		// ---------------------------------

		function drawModule(x: number, y: number) {

			const px = offset + x * cell
			const py = offset + y * cell

			ctx.fillStyle = fill

			switch (settings.shape) {

				// Круг

				case "circle":

					ctx.beginPath()

					ctx.arc(
						px + cell / 2,
						py + cell / 2,
						cell * 0.48,
						0,
						Math.PI * 2
					)

					ctx.fill()

					break


				// Закруглённый квадрат

				case "rounded":

					roundedRect(
						px,
						py,
						cell,
						cell,
						cell * settings.radius
					)

					break


				// Ромб

				case "diamond":

					ctx.beginPath()

					ctx.moveTo(
						px + cell / 2,
						py
					)

					ctx.lineTo(
						px + cell,
						py + cell / 2
					)

					ctx.lineTo(
						px + cell / 2,
						py + cell
					)

					ctx.lineTo(
						px,
						py + cell / 2
					)

					ctx.closePath()

					ctx.fill()

					break


				// Обычный квадрат

				default:

					ctx.fillRect(
						px,
						py,
						cell,
						cell
					)
			}
		}


		// ---------------------------------
		// ПРОВЕРКА ПОИСКОВЫХ МАРКЕРОВ
		// ---------------------------------

		function isFinder(x: number, y: number) {

			return (
				(x < 7 && y < 7) ||

				(x >= size - 7 && y < 7) ||

				(x < 7 && y >= size - 7)
			)
		}


		// ---------------------------------
		// ОТРИСОВКА ПОИСКОВОГО МАРКЕРА
		// ---------------------------------

		function drawFinder(x: number, y: number) {

			const px = offset + x * cell
			const py = offset + y * cell

			const radius = Math.max(
				0,
				Math.min(1, settings.finderRadius)
			)

			const color =
				settings.finderColor || fill

			// Внешний квадрат

			ctx.fillStyle = color

			roundedRect(
				px,
				py,
				cell * 7,
				cell * 7,
				cell * 3.5 * radius
			)

			// Внутренняя область

			ctx.fillStyle = settings.background

			roundedRect(
				px + cell,
				py + cell,
				cell * 5,
				cell * 5,
				cell * 2.5 * radius
			)

			// Центральный квадрат

			ctx.fillStyle = color

			roundedRect(
				px + cell * 2,
				py + cell * 2,
				cell * 3,
				cell * 3,
				cell * 1.5 * radius
			)
		}


		// ---------------------------------
		// ОТРИСОВКА ВСЕХ МОДУЛЕЙ
		// ---------------------------------

		for (let y = 0; y < size; y++) {
			for (let x = 0; x < size; x++) {

				if (matrix[y][x] !== 1) continue

				if (isFinder(x, y)) continue

				// Служебные модули не скругляем

				if (reserved[y][x]) {

					ctx.fillStyle = fill

					ctx.fillRect(
						offset + x * cell,
						offset + y * cell,
						cell,
						cell
					)

				} else {

					drawModule(x, y)
				}
			}
		}


		// ---------------------------------
		// ПОИСКОВЫЕ МАРКЕРЫ
		// ---------------------------------

		drawFinder(0, 0)

		drawFinder(size - 7, 0)

		drawFinder(0, size - 7)

		return canvas
	}


	// =====================================
	// СОЗДАНИЕ QR-КОДА
	// =====================================

	static create(input: unknown, options: QROptions = {}) {

		const settings = this.getSettings(options)

		const qr = this.generate(
			input,
			settings.version
		)

		const target = settings.canvas
		const canvas = typeof target === "string"
			? document.querySelector<HTMLCanvasElement>(target)
			: target ?? document.createElement("canvas")
		if (!canvas) throw new Error("Canvas не найден")

		this.render(qr, canvas, settings)

		return {
			...qr,
			canvas,

			// Получение PNG в Base64

			toDataURL: () => {
				return canvas.toDataURL("image/png")
			},

			// Скачивание PNG

			download: (filename = "qrcode.png") => {

				const link = document.createElement("a")

				link.download = filename

				link.href =
					canvas.toDataURL("image/png")

				link.click()
			},

			// Изменение стиля без повторной генерации

			updateStyle: (newOptions: QROptions = {}) => {

				Object.assign(settings, {
					...newOptions,

					gradient: {
						...settings.gradient,
						...newOptions.gradient
					}
				})

				this.render(qr, canvas, settings)

				return canvas
			}
		}
	}
}
